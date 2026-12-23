// Envío de facturas y notas crédito al proveedor tecnológico (ADR-0017, decisiones 11 y 12). El
// documento nace PENDING dentro de la transacción del cobro; aquí se envía DESPUÉS del commit
// (ASYNC_OPERATION: ningún efecto externo dentro de una transacción). La venta sigue pagada pase lo
// que pase con el envío.
//
// Un envío: (1) reclama el documento bajo el bloqueo de su venta (marca el intento, para que la tarea
// de reintento y un "Reenviar" a la vez no emitan dos veces); (2) llama al proveedor sin bloqueos;
// (3) guarda el resultado bajo el mismo bloqueo, sin pisar un ACCEPTED.
import { prisma } from "../../../common/configs/prismaClient.js";
import { logger } from "../../../common/configs/logger.config.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { moneyText } from "../../../common/utils/money.utils.js";
import { loadSettings, providerCredentials } from "../billingSettings/billingSettings.service.js";
import { providerFor } from "./providers.js";
import {
  buildDocument,
  canDispatch,
  DOC_STATUSES,
  DOC_TYPES,
  MAX_AUTOMATIC_ATTEMPTS,
  messagesText,
  RETRY_AFTER_MINUTES,
} from "./electronicDocumentsTerms.js";

const PROVIDER_TIMEOUT_MS = 20_000;

const OWNER_SELECT = Object.freeze({
  own_document_type: true,
  own_document_number: true,
  own_name: true,
  own_person_type: true,
  own_email: true,
  own_mobile: true,
  own_address: true,
  tbl_municipalities: { select: { mun_code: true } },
});

const lineDto = (line) => ({
  description: line.sln_description,
  quantity: line.sln_quantity.toString(),
  unitPrice: moneyText(line.sln_unit_price),
  discount: moneyText(line.sln_discount),
  vat: line.sln_vat,
  vatRate: line.sln_vat_rate.toString(),
  base: moneyText(line.sln_base),
  vatAmount: moneyText(line.sln_vat_amount),
  total: moneyText(line.sln_total),
});

/** Datos de la venta o de la nota para el adaptador. */
const loadDocument = async (doc, ctx) => {
  const [settings, clinic] = await Promise.all([loadSettings(ctx), prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId } })]);
  const municipality = settings.mun_id ? await prisma.tbl_municipalities.findUnique({ where: { mun_id: settings.mun_id }, select: { mun_code: true } }) : null;
  const common = { type: doc.edc_type, number: doc.edc_number, settings, clinic, municipality };
  if (doc.edc_type === DOC_TYPES.INVOICE) {
    const sale = await prisma.tbl_sales.findFirst({
      where: { sal_id: doc.sal_id, cli_id: ctx.cliId },
      include: { tbl_sale_lines: { orderBy: { sln_order: "asc" } }, tbl_sale_payments: true, tbl_owners: { select: OWNER_SELECT } },
    });
    return {
      settings,
      document: buildDocument({
        ...common,
        issuedAt: sale.sal_paid_at,
        buyer: sale.sal_buyer_type === "OWNER" ? sale.tbl_owners : null,
        lines: sale.tbl_sale_lines.map(lineDto),
        totals: { subtotal: moneyText(sale.sal_subtotal), discount: moneyText(sale.sal_discount_total), vat: moneyText(sale.sal_vat_total), total: moneyText(sale.sal_total) },
      }),
    };
  }
  const note = await prisma.tbl_credit_notes.findFirst({
    where: { cnt_id: doc.cnt_id, cli_id: ctx.cliId },
    include: {
      tbl_credit_note_lines: { include: { tbl_sale_lines: true } },
      tbl_sales: { include: { tbl_owners: { select: OWNER_SELECT }, tbl_electronic_documents: { select: { edc_number: true, edc_cufe: true } } } },
    },
  });
  return {
    settings,
    document: buildDocument({
      ...common,
      issuedAt: note.cnt_create_at,
      buyer: note.tbl_sales.sal_buyer_type === "OWNER" ? note.tbl_sales.tbl_owners : null,
      lines: note.tbl_credit_note_lines.map((l) => ({
        description: l.tbl_sale_lines.sln_description,
        quantity: l.cnl_quantity?.toString() ?? null,
        vat: l.tbl_sale_lines.sln_vat,
        vatRate: l.tbl_sale_lines.sln_vat_rate.toString(),
        base: moneyText(l.cnl_base),
        vatAmount: moneyText(l.cnl_vat_amount),
        total: moneyText(l.cnl_total),
      })),
      totals: { subtotal: moneyText(note.cnt_subtotal), vat: moneyText(note.cnt_vat_total), total: moneyText(note.cnt_total) },
      reference: { number: note.tbl_sales.tbl_electronic_documents?.edc_number ?? null, cufe: note.tbl_sales.tbl_electronic_documents?.edc_cufe ?? null },
      concept: note.cnt_concept,
      reason: note.cnt_reason,
    }),
  };
};

/** Venta a la que pertenece el documento (su bloqueo serializa los envíos del mismo documento). */
const saleIdOf = async (doc, ctx) => {
  if (doc.sal_id) return doc.sal_id;
  const note = await prisma.tbl_credit_notes.findFirst({ where: { cnt_id: doc.cnt_id, cli_id: ctx.cliId }, select: { sal_id: true } });
  return note.sal_id;
};

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_resolve, reject) => setTimeout(() => reject(new Error("El proveedor no respondió a tiempo.")), ms).unref?.())]);

/**
 * Envía un documento y guarda el resultado. Nunca lanza por un fallo del proveedor: lo deja en el
 * documento (SEND_ERROR o REJECTED). `manual`: "Reenviar" (permite reenviar un rechazado).
 * Devuelve { edcId, status, messages } o null si no se envió (aceptado, rechazado sin pedirlo o en curso).
 */
export const dispatchDocument = async (edcId, ctx, { manual = false } = {}) => {
  const doc = await prisma.tbl_electronic_documents.findFirst({ where: { edc_id: edcId, cli_id: ctx.cliId } });
  if (!doc) return null;
  const salId = await saleIdOf(doc, ctx);
  const claimed = await withLockedTransaction({ VENTA: salId }, async (tx) => {
    const current = await tx.tbl_electronic_documents.findFirst({ where: { edc_id: edcId, cli_id: ctx.cliId } });
    if (!canDispatch(current, { manual })) return null;
    await tx.tbl_electronic_documents.update({ where: { edc_id: edcId }, data: { edc_last_attempt_at: new Date(), edc_attempts: { increment: 1 } } });
    return current;
  });
  if (!claimed) return null;

  let result;
  try {
    const { settings, document } = await loadDocument(claimed, ctx);
    const adapter = providerFor(claimed.edc_provider);
    if (!adapter) throw new Error(`El proveedor ${claimed.edc_provider} no está disponible.`);
    result = await withTimeout(adapter.emit(document, providerCredentials(settings)), PROVIDER_TIMEOUT_MS);
  } catch (err) {
    logger.warn(`Envío del documento ${claimed.edc_number} falló: ${err.message}`);
    result = { status: DOC_STATUSES.SEND_ERROR, messages: [String(err.message ?? err).slice(0, 500)] };
  }
  const status = Object.values(DOC_STATUSES).includes(result.status) ? result.status : DOC_STATUSES.SEND_ERROR;
  await withLockedTransaction({ VENTA: salId }, async (tx) => {
    const current = await tx.tbl_electronic_documents.findFirst({ where: { edc_id: edcId, cli_id: ctx.cliId }, select: { edc_status: true } });
    if (current.edc_status === DOC_STATUSES.ACCEPTED) return;
    await tx.tbl_electronic_documents.update({
      where: { edc_id: edcId },
      data: {
        edc_status: status,
        edc_provider_ref: result.providerRef ?? null,
        edc_cufe: status === DOC_STATUSES.ACCEPTED ? result.cufe : null,
        edc_accepted_at: status === DOC_STATUSES.ACCEPTED ? new Date() : null,
        edc_messages: messagesText(result.messages),
        edc_pdf_url: result.pdfUrl ?? null,
        edc_xml_url: result.xmlUrl ?? null,
      },
    });
  });
  return { edcId, status, messages: result.messages ?? [] };
};

/** Envía sin dejar que un fallo inesperado (BD, red) tumbe la respuesta del cobro: queda para el reintento. */
export const dispatchQuietly = async (edcId, ctx) => {
  try {
    return await dispatchDocument(edcId, ctx);
  } catch (err) {
    logger.error(`No se pudo enviar el documento ${edcId}: ${err.message}`);
    return null;
  }
};

/** "Reenviar" desde la venta: pendientes, con error de envío o rechazados ya corregidos. */
export const resendDocument = async ({ edcId, ctx }) => {
  const doc = await prisma.tbl_electronic_documents.findFirst({ where: { edc_id: edcId, cli_id: ctx.cliId } });
  if (!doc) throw notFound("No se encontró el documento electrónico.");
  if (doc.edc_status === DOC_STATUSES.ACCEPTED) throw httpError(409, "El documento ya fue aceptado por la DIAN.");
  const result = await dispatchDocument(edcId, ctx, { manual: true });
  if (!result) throw httpError(409, "El documento se está enviando. Espera un minuto y revisa su estado.");
  const messages = {
    [DOC_STATUSES.ACCEPTED]: "La DIAN aceptó el documento.",
    [DOC_STATUSES.REJECTED]: "La DIAN rechazó el documento. Revisa los mensajes, corrige y reenvía.",
    [DOC_STATUSES.SEND_ERROR]: "El proveedor no respondió. Se reintentará solo.",
  };
  return { message: messages[result.status] ?? "Documento enviado.", status: result.status };
};

/**
 * Reintento de la tarea programada para una clínica (ya en su alcance): pendientes o con error de envío
 * de hace más de RETRY_AFTER_MINUTES, con menos de MAX_AUTOMATIC_ATTEMPTS intentos.
 */
export const retryPendingDocuments = async (ctx) => {
  const before = new Date(Date.now() - RETRY_AFTER_MINUTES * 60_000);
  const docs = await prisma.tbl_electronic_documents.findMany({
    where: {
      cli_id: ctx.cliId,
      edc_status: { in: [DOC_STATUSES.PENDING, DOC_STATUSES.SEND_ERROR] },
      edc_attempts: { lt: MAX_AUTOMATIC_ATTEMPTS },
      edc_update_at: { lt: before },
    },
    select: { edc_id: true },
    orderBy: { edc_create_at: "asc" },
    take: 50,
  });
  let sent = 0;
  for (const { edc_id: edcId } of docs) {
    if (await dispatchQuietly(edcId, ctx)) sent += 1;
  }
  return { pending: docs.length, sent };
};

/** Documentos que necesitan atención (rechazados o con error), para el inicio. */
export const getDocumentAlerts = async (ctx) => {
  const groups = await prisma.tbl_electronic_documents.groupBy({
    by: ["edc_status"],
    where: { cli_id: ctx.cliId, edc_status: { in: [DOC_STATUSES.REJECTED, DOC_STATUSES.SEND_ERROR, DOC_STATUSES.PENDING] } },
    _count: { _all: true },
  });
  return Object.fromEntries(Object.values(DOC_STATUSES).filter((s) => s !== DOC_STATUSES.ACCEPTED).map((s) => [s, groups.find((g) => g.edc_status === s)?._count._all ?? 0]));
};
