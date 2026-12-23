// Notas crédito (ADR-0017, decisión 13): la única forma de corregir una venta pagada. Devuelven
// unidades (devolución o anulación, que pueden volver al inventario) o solo dinero (descuento o ajuste
// de precio). Nunca acreditan más de lo cobrado por línea. Se numeran con la resolución de su tipo: la
// interna (NC) para un recibo y la electrónica para una factura, que antes debe estar aceptada.
import { prisma } from "../../../common/configs/prismaClient.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { moneyGt, moneyText, sumMoney, toMoney } from "../../../common/utils/money.utils.js";
import { registerSaleReturn } from "../../inventory/stockMovements/stockMovements.service.js";
import { billingContext, nextDocumentNumber, requireActiveResolution } from "../billingSettings/billingSettings.service.js";
import { creditNoteResolutionType, documentLabel, RESOLUTION_TYPES } from "../billingSettings/billingSettingsTerms.js";
import { assertSessionStillOpen, requireOpenSession, sessionSummary } from "../cashSessions/cashSessions.service.js";
import { dispatchQuietly } from "../electronicDocuments/electronicDocuments.service.js";
import { DOC_STATUSES, DOC_TYPES } from "../electronicDocuments/electronicDocumentsTerms.js";
import { creditLine, LINE_KINDS, QUANTITY_CONCEPTS, SALE_STATES } from "../sales/salesTerms.js";

const NOTE_IDEMPOTENCY = Object.freeze({
  model: "tbl_credit_notes",
  keyField: "cnt_idempotency_key",
  hashField: "cnt_idempotency_hash",
  ownerField: "cnt_create_by",
  replay: (row) => ({ message: "Nota crédito registrada.", cntId: row.cnt_id, number: documentLabel(row.cnt_doc_prefix, row.cnt_doc_number) }),
});

/** Lo ya acreditado por línea en notas anteriores (Map sln_id → { amount, quantity }). */
const previousCredits = async (tx, salId, ctx) => {
  const rows = await tx.tbl_credit_note_lines.findMany({
    where: { cli_id: ctx.cliId, tbl_credit_notes: { sal_id: salId } },
    select: { sln_id: true, cnl_total: true, cnl_quantity: true },
  });
  const map = new Map();
  for (const row of rows) {
    const current = map.get(row.sln_id) ?? { amount: toMoney(0), quantity: toMoney(0) };
    map.set(row.sln_id, { amount: current.amount.plus(row.cnl_total), quantity: current.quantity.plus(row.cnl_quantity ?? 0) });
  }
  return map;
};

/**
 * @param {object} input { salId, concept, reason, refundMethod, lines: [{ slnId, quantity?, amount?, restock? }] }
 */
export const createCreditNote = async ({ salId, concept, reason, refundMethod, lines, ctx, idempotencyKey }) => {
  const result = await runIdempotent({
    target: NOTE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { salId, concept, reason, refundMethod, lines },
    execute: async (idempotencyData) => {
      const sale = await prisma.tbl_sales.findFirst({
        where: { sal_id: salId, cli_id: ctx.cliId },
        select: { sal_state: true, sal_doc_type: true, tbl_electronic_documents: { select: { edc_status: true } } },
      });
      if (!sale) throw notFound("No se encontró la venta.");
      if (sale.sal_state !== SALE_STATES.PAID) throw httpError(409, "Solo se hace nota crédito de una venta pagada.");
      if (sale.sal_doc_type === "INVOICE" && sale.tbl_electronic_documents?.edc_status !== DOC_STATUSES.ACCEPTED) {
        throw httpError(409, "La factura aún no está aceptada por la DIAN: espera la respuesta o reenvíala antes de hacer la nota crédito.");
      }
      const noteType = creditNoteResolutionType(sale.sal_doc_type);
      const resolution = await requireActiveResolution(noteType, ctx);
      const session = refundMethod === "CASH" ? await requireOpenSession(ctx) : null;
      const { provider } = await billingContext(ctx);
      const locks = { VENTA: salId, RESOLUCION_FACTURACION: resolution.irs_id, ...(session ? { TURNO_CAJA: session.csh_id } : {}) };

      return withLockedTransaction(locks, async (tx) => {
        if (session) await assertSessionStillOpen(tx, session.csh_id, ctx);
        const saleLines = await tx.tbl_sale_lines.findMany({ where: { sal_id: salId, cli_id: ctx.cliId }, orderBy: { sln_order: "asc" } });
        const previous = await previousCredits(tx, salId, ctx);
        const credited = lines.map((request) => {
          const line = saleLines.find((l) => l.sln_id === request.slnId);
          if (!line) throw notFound("Una de las líneas no es de esta venta.");
          const amounts = creditLine({
            concept,
            line: { total: line.sln_total, quantity: line.sln_quantity, vatRate: line.sln_vat_rate },
            previous: previous.get(line.sln_id) ?? { amount: 0, quantity: 0 },
            request,
            description: line.sln_description,
          });
          if (amounts.error) throw httpError(400, amounts.error);
          const restock = Boolean(request.restock) && QUANTITY_CONCEPTS.includes(concept) && line.sln_kind === LINE_KINDS.PRODUCT && line.sln_moves_stock;
          return { line, amounts, restock };
        });
        if (new Set(lines.map((l) => l.slnId)).size !== lines.length) throw httpError(400, "Una línea aparece dos veces en la nota.");
        const total = sumMoney(credited.map((c) => c.amounts.total));
        if (!total.greaterThan(0)) throw httpError(400, "La nota crédito debe acreditar un valor mayor que cero.");
        if (session) {
          const current = await tx.tbl_cash_sessions.findFirst({ where: { csh_id: session.csh_id } });
          const { expected } = await sessionSummary(tx, current, ctx);
          if (moneyGt(total, expected)) throw httpError(409, `No hay suficiente efectivo en tu turno para devolver ${moneyText(total)} (hay ${moneyText(expected)}).`);
        }

        const numbering = await nextDocumentNumber(tx, resolution.irs_id, ctx);
        const number = documentLabel(numbering.prefix, numbering.number);
        const cntId = newId();
        await tx.tbl_credit_notes.create({
          data: {
            cnt_id: cntId,
            cli_id: ctx.cliId,
            sal_id: salId,
            cnt_concept: concept,
            cnt_reason: reason,
            cnt_doc_type: noteType,
            irs_id: numbering.irsId,
            cnt_doc_prefix: numbering.prefix,
            cnt_doc_number: numbering.number,
            cnt_subtotal: sumMoney(credited.map((c) => c.amounts.base)).toFixed(2),
            cnt_vat_total: sumMoney(credited.map((c) => c.amounts.vat)).toFixed(2),
            cnt_total: total.toFixed(2),
            cnt_refund_method: refundMethod,
            csh_id: session?.csh_id ?? null,
            cnt_create_by: ctx.useId,
            ...idempotencyData,
          },
        });
        await tx.tbl_credit_note_lines.createMany({
          data: credited.map(({ line, amounts, restock }) => ({
            cnl_id: newId(),
            cli_id: ctx.cliId,
            cnt_id: cntId,
            sln_id: line.sln_id,
            cnl_quantity: amounts.quantity ? amounts.quantity.toFixed(2) : null,
            cnl_base: amounts.base.toFixed(2),
            cnl_vat_amount: amounts.vat.toFixed(2),
            cnl_total: amounts.total.toFixed(2),
            cnl_restock: restock,
          })),
        });
        for (const { line, amounts, restock } of credited) {
          if (restock) await registerSaleReturn(tx, { prdId: line.prd_id, pltId: line.plt_id, quantity: amounts.quantity.toFixed(2), cntId, reason }, ctx);
        }
        let edcId = null;
        if (noteType === RESOLUTION_TYPES.CREDIT_NOTE) {
          edcId = newId();
          await tx.tbl_electronic_documents.create({
            data: { edc_id: edcId, cli_id: ctx.cliId, edc_type: DOC_TYPES.CREDIT_NOTE, cnt_id: cntId, edc_number: number, edc_status: DOC_STATUSES.PENDING, edc_provider: provider },
          });
        }
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.CREDIT_NOTE,
          recordId: cntId,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: [
            { field: "venta", oldValue: null, newValue: salId },
            { field: "documento", oldValue: null, newValue: number },
            { field: "concepto", oldValue: null, newValue: concept },
            { field: "total", oldValue: null, newValue: total.toFixed(2) },
            { field: "motivo", oldValue: null, newValue: reason },
          ],
        });
        return { message: "Nota crédito registrada.", cntId, number, edcId };
      });
    },
  });
  if (result.edcId) {
    const sent = await dispatchQuietly(result.edcId, ctx);
    return { ...result, documentStatus: sent?.status ?? DOC_STATUSES.PENDING };
  }
  return result;
};
