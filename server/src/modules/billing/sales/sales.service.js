// Ventas (ADR-0017, decisiones 3 a 8, 10, 12 y 14). Una venta nace abierta (borrador editable), se cobra
// una sola vez y no se edita después: una corrección es una nota crédito (creditNotes). Cobrar es una
// operación entre módulos (CROSS_MODULE_OPERATION): bajo el bloqueo TURNO_CAJA → VENTA → PRODUCTO →
// RESOLUCION_FACTURACION recalcula las líneas, descuenta el inventario, toma el número, registra los
// pagos y deja la factura electrónica PENDING. El envío al proveedor va después del commit.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { renderReceiptPdf } from "../../../common/services/pdf.service.js";
import { containsFilter, dateRangeFilter, filtersWhere, idFilter, paginate } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { addDaysToDateOnly, dateOnlyToDate } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { moneyText, optionalMoneyText, roundMoney, toMoney } from "../../../common/utils/money.utils.js";
import { lotsWithStock } from "../../inventory/products/products.service.js";
import { fefoSort, isExpired } from "../../inventory/stockMovements/stockMovementsTerms.js";
import { registerSaleExit } from "../../inventory/stockMovements/stockMovements.service.js";
import { billingContext, nextDocumentNumber, requireActiveResolution } from "../billingSettings/billingSettings.service.js";
import { DOC_MODES, documentLabel, saleResolutionType } from "../billingSettings/billingSettingsTerms.js";
import { assertSessionStillOpen, requireOpenSession } from "../cashSessions/cashSessions.service.js";
import { PAYMENT_METHODS } from "../cashSessions/cashSessionsTerms.js";
import { dispatchQuietly } from "../electronicDocuments/electronicDocuments.service.js";
import { DOC_STATUSES, DOC_TYPES } from "../electronicDocuments/electronicDocumentsTerms.js";
import {
  BUYER_TYPES,
  CHARGEABLE_RECORD_TYPES,
  checkPayments,
  LINE_KINDS,
  lineAmounts,
  MAX_LINES,
  missingBuyerData,
  SALE_STATES,
  saleTotals,
  SUGGESTION_DAYS,
} from "./salesTerms.js";

const NOT_FOUND = "No se encontró la venta.";
const NOT_OPEN = "La venta ya no está abierta: no se puede cambiar.";
const ALREADY_CHARGED = "Esta atención ya se cobró en otra venta.";

// ---------------------------------------------------------------------------------------------
// 1. Consultas.
// ---------------------------------------------------------------------------------------------

const LIST_SELECT = Object.freeze({
  sal_id: true,
  sal_state: true,
  sal_buyer_type: true,
  sal_doc_type: true,
  sal_doc_prefix: true,
  sal_doc_number: true,
  sal_total: true,
  sal_paid_at: true,
  sal_create_at: true,
  own_id: true,
  pet_id: true,
  tbl_owners: { select: { own_name: true, own_document_number: true } },
  tbl_pets: { select: { pet_name: true, pet_record_number: true } },
  created_by_user: USER_NAME_SELECT,
  tbl_electronic_documents: { select: { edc_id: true, edc_status: true } },
  _count: { select: { tbl_sale_lines: true, tbl_credit_notes: true } },
});

const buyerName = (row) => (row.sal_buyer_type === BUYER_TYPES.OWNER ? (row.tbl_owners?.own_name ?? null) : "Consumidor final");

const listDto = (row) => ({
  salId: row.sal_id,
  state: row.sal_state,
  buyerType: row.sal_buyer_type,
  buyerName: buyerName(row),
  ownId: row.own_id,
  petId: row.pet_id,
  petName: row.tbl_pets?.pet_name ?? null,
  docType: row.sal_doc_type,
  number: documentLabel(row.sal_doc_prefix, row.sal_doc_number),
  total: optionalMoneyText(row.sal_total),
  paidAt: row.sal_paid_at,
  createdAt: row.sal_create_at,
  createdByName: userFullName(row.created_by_user),
  documentStatus: row.tbl_electronic_documents?.edc_status ?? null,
  linesCount: row._count.tbl_sale_lines,
  creditNotesCount: row._count.tbl_credit_notes,
});

const lineDto = (line, credited) => ({
  slnId: line.sln_id,
  order: line.sln_order,
  kind: line.sln_kind,
  svcId: line.svc_id,
  prdId: line.prd_id,
  pltId: line.plt_id,
  lotNumber: line.tbl_product_lots?.plt_number ?? null,
  clrId: line.clr_id,
  description: line.sln_description,
  quantity: line.sln_quantity.toFixed(2),
  unitPrice: moneyText(line.sln_unit_price),
  discount: moneyText(line.sln_discount),
  vat: line.sln_vat,
  vatRate: line.sln_vat_rate.toFixed(2),
  base: moneyText(line.sln_base),
  vatAmount: moneyText(line.sln_vat_amount),
  total: moneyText(line.sln_total),
  movesStock: line.sln_moves_stock,
  creditedAmount: moneyText(credited?.amount ?? 0),
  creditedQuantity: (credited?.quantity ?? toMoney(0)).toFixed(2),
});

const DETAIL_INCLUDE = Object.freeze({
  tbl_owners: { select: { own_name: true, own_document_type: true, own_document_number: true, own_email: true, own_person_type: true, mun_id: true } },
  tbl_pets: { select: { pet_name: true, pet_record_number: true } },
  tbl_sale_lines: { orderBy: { sln_order: "asc" }, include: { tbl_product_lots: { select: { plt_number: true } } } },
  tbl_sale_payments: { orderBy: { spy_create_at: "asc" } },
  tbl_credit_notes: { orderBy: { cnt_create_at: "asc" }, include: { tbl_credit_note_lines: true, tbl_electronic_documents: true } },
  tbl_electronic_documents: true,
  created_by_user: USER_NAME_SELECT,
  paid_by_user: USER_NAME_SELECT,
  discarded_by_user: USER_NAME_SELECT,
});

const documentDto = (doc) =>
  doc
    ? {
        edcId: doc.edc_id,
        number: doc.edc_number,
        status: doc.edc_status,
        cufe: doc.edc_cufe,
        attempts: doc.edc_attempts,
        lastAttemptAt: doc.edc_last_attempt_at,
        acceptedAt: doc.edc_accepted_at,
        messages: doc.edc_messages ? doc.edc_messages.split("\n") : [],
        pdfUrl: doc.edc_pdf_url,
      }
    : null;

/** Lo ya acreditado por línea (Map sln_id → { amount, quantity }). */
const creditedByLine = (notes) => {
  const map = new Map();
  for (const note of notes) {
    for (const line of note.tbl_credit_note_lines) {
      const current = map.get(line.sln_id) ?? { amount: toMoney(0), quantity: toMoney(0) };
      map.set(line.sln_id, { amount: current.amount.plus(line.cnl_total), quantity: current.quantity.plus(line.cnl_quantity ?? 0) });
    }
  }
  return map;
};

const detailDto = (row) => {
  const credited = creditedByLine(row.tbl_credit_notes);
  return {
    ...listDto({ ...row, _count: { tbl_sale_lines: row.tbl_sale_lines.length, tbl_credit_notes: row.tbl_credit_notes.length } }),
    notes: row.sal_notes,
    owner: row.tbl_owners
      ? {
          name: row.tbl_owners.own_name,
          documentType: row.tbl_owners.own_document_type,
          documentNumber: row.tbl_owners.own_document_number,
          email: row.tbl_owners.own_email,
          personType: row.tbl_owners.own_person_type,
          munId: row.tbl_owners.mun_id,
        }
      : null,
    subtotal: optionalMoneyText(row.sal_subtotal),
    discountTotal: optionalMoneyText(row.sal_discount_total),
    vatTotal: optionalMoneyText(row.sal_vat_total),
    change: optionalMoneyText(row.sal_change),
    cshId: row.csh_id,
    paidByName: userFullName(row.paid_by_user),
    discardedAt: row.sal_discarded_at,
    discardedByName: userFullName(row.discarded_by_user),
    discardReason: row.sal_discard_reason,
    lines: row.tbl_sale_lines.map((line) => lineDto(line, credited.get(line.sln_id))),
    payments: row.tbl_sale_payments.map((p) => ({
      method: p.spy_method,
      methodLabel: PAYMENT_METHODS[p.spy_method] ?? p.spy_method,
      amount: moneyText(p.spy_amount),
      reference: p.spy_reference,
    })),
    creditNotes: row.tbl_credit_notes.map((note) => ({
      cntId: note.cnt_id,
      number: documentLabel(note.cnt_doc_prefix, note.cnt_doc_number),
      docType: note.cnt_doc_type,
      concept: note.cnt_concept,
      reason: note.cnt_reason,
      total: moneyText(note.cnt_total),
      refundMethod: note.cnt_refund_method,
      createdAt: note.cnt_create_at,
      document: documentDto(note.tbl_electronic_documents),
    })),
    document: documentDto(row.tbl_electronic_documents),
  };
};

export const paginationSales = async ({ state, search, ownId, petId, from, to, first, rows, page, limit }, ctx) => {
  const number = search && /^\d+$/.test(search.trim()) ? Number(search.trim()) : null;
  const where = filtersWhere({ cli_id: ctx.cliId }, [
    state ? { sal_state: state } : null,
    idFilter("own_id", ownId),
    idFilter("pet_id", petId),
    search
      ? {
          OR: [
            { tbl_owners: containsFilter("own_name", search) },
            { tbl_owners: containsFilter("own_document_number", search) },
            { tbl_pets: containsFilter("pet_name", search) },
            ...(number ? [{ sal_doc_number: number }] : []),
          ],
        }
      : null,
    dateRangeFilter("sal_create_at", from, to),
  ]);
  const result = await paginate(prisma.tbl_sales, { where, select: LIST_SELECT, orderBy: [{ sal_create_at: "desc" }, { sal_id: "desc" }] }, { first, rows, page, limit });
  return { ...result, results: result.results.map(listDto) };
};

export const loadSaleDetail = async (db, salId, ctx) => {
  const row = await db.tbl_sales.findFirst({ where: { sal_id: salId, cli_id: ctx.cliId }, include: DETAIL_INCLUDE });
  if (!row) throw notFound(NOT_FOUND);
  return row;
};

export const getSale = async (salId, ctx) => detailDto(await loadSaleDetail(prisma, salId, ctx));

/** Recibo de caja en PDF (solo de ventas pagadas con recibo interno; la factura la emite el proveedor). */
export const getReceiptPdf = async (salId, ctx) => {
  const sale = await getSale(salId, ctx);
  if (sale.state !== SALE_STATES.PAID) throw httpError(409, "Solo se imprime el recibo de una venta pagada.");
  const clinic = await prisma.tbl_clinics.findUnique({
    where: { cli_id: ctx.cliId },
    select: { cli_name: true, cli_tax_id: true, cli_address: true, cli_city: true, cli_phone: true, cli_email: true, cli_timezone: true },
  });
  const cashier = await prisma.tbl_sales.findFirst({ where: { sal_id: salId, cli_id: ctx.cliId }, select: { paid_by_user: USER_NAME_SELECT } });
  const buyer = sale.owner ? `${sale.owner.name} · ${sale.owner.documentType} ${sale.owner.documentNumber}` : "Consumidor final";
  const buffer = await renderReceiptPdf({
    clinic: { name: clinic.cli_name, taxId: clinic.cli_tax_id, address: clinic.cli_address, city: clinic.cli_city, phone: clinic.cli_phone, email: clinic.cli_email },
    timezone: clinic.cli_timezone,
    number: sale.number,
    title: sale.docType === "INVOICE" ? "Factura electrónica de venta" : "Recibo de caja",
    paidAt: sale.paidAt,
    buyer,
    pet: sale.petName,
    lines: sale.lines,
    subtotal: sale.subtotal,
    vatTotal: sale.vatTotal,
    total: sale.total,
    payments: sale.payments.map((p) => ({ label: p.methodLabel, reference: p.reference, amount: p.amount })),
    change: sale.change,
    notes: sale.notes,
    cashierName: userFullName(cashier?.paid_by_user),
    cufe: sale.document?.cufe ?? null,
  });
  return { buffer, fileName: `${(sale.number ?? "venta").toLowerCase()}.pdf` };
};

/**
 * Atenciones cerradas sin cobrar de los últimos SUGGESTION_DAYS días (decisión 6), de la mascota o de
 * las mascotas del propietario, con las líneas que se sugieren: el servicio de ese tipo de atención y,
 * en la vacunación con lote del inventario, la vacuna, y en la desparasitación con lote, el producto con la
 * cantidad usada (sin volver a descontarlos).
 */
export const pendingCharges = async ({ ownId, petId }, ctx) => {
  if (!ownId && !petId) return [];
  const today = await clinicToday(ctx.cliId);
  const since = dateOnlyToDate(addDaysToDateOnly(today, -SUGGESTION_DAYS));
  const records = await prisma.tbl_clinical_records.findMany({
    where: {
      cli_id: ctx.cliId,
      clr_state: "CLOSED",
      clr_type: { in: CHARGEABLE_RECORD_TYPES },
      clr_attended_at: { gte: since },
      ...(petId ? { pet_id: petId } : { tbl_pets: { own_id: ownId } }),
    },
    select: { clr_id: true, clr_type: true, clr_attended_at: true, pet_id: true, tbl_pets: { select: { pet_name: true } } },
    orderBy: { clr_attended_at: "desc" },
    take: 50,
  });
  if (!records.length) return [];
  const clrIds = records.map((r) => r.clr_id);
  const [charged, services, vaccinations, dewormings] = await Promise.all([
    prisma.tbl_sale_lines.findMany({ where: { cli_id: ctx.cliId, sln_charged_clr: { in: clrIds } }, select: { sln_charged_clr: true } }),
    prisma.tbl_services.findMany({
      where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS, svc_attention: { in: CHARGEABLE_RECORD_TYPES } },
      select: { svc_id: true, svc_name: true, svc_price: true, svc_vat: true, svc_attention: true },
      orderBy: { svc_name: "asc" },
    }),
    prisma.tbl_vaccinations.findMany({
      where: { clr_id: { in: clrIds }, plt_id: { not: null } },
      select: { clr_id: true, plt_id: true, tbl_product_lots: { select: { plt_number: true, tbl_products: { select: { prd_id: true, prd_name: true, prd_sale_price: true, prd_vat: true } } } } },
    }),
    prisma.tbl_dewormings.findMany({
      where: { clr_id: { in: clrIds }, plt_id: { not: null } },
      select: {
        clr_id: true,
        plt_id: true,
        dwm_quantity: true,
        tbl_product_lots: { select: { plt_number: true, tbl_products: { select: { prd_id: true, prd_name: true, prd_sale_price: true, prd_vat: true } } } },
      },
    }),
  ]);
  const chargedIds = new Set(charged.map((c) => c.sln_charged_clr));
  return records
    .filter((r) => !chargedIds.has(r.clr_id))
    .map((record) => {
      const service = services.find((s) => s.svc_attention === record.clr_type);
      const used = [...(vaccinations ?? []), ...(dewormings ?? [])].find((v) => v.clr_id === record.clr_id);
      const product = used?.tbl_product_lots?.tbl_products;
      const lines = [];
      if (service) {
        lines.push({ kind: LINE_KINDS.SERVICE, svcId: service.svc_id, description: service.svc_name, quantity: "1", unitPrice: moneyText(service.svc_price), vat: service.svc_vat, clrId: record.clr_id });
      }
      if (product) {
        lines.push({
          kind: LINE_KINDS.PRODUCT,
          prdId: product.prd_id,
          pltId: used.plt_id,
          lotNumber: used.tbl_product_lots.plt_number,
          description: product.prd_name,
          quantity: used.dwm_quantity ? used.dwm_quantity.toString() : "1",
          unitPrice: optionalMoneyText(product.prd_sale_price) ?? "0.00",
          vat: product.prd_vat,
          clrId: record.clr_id,
        });
      }
      return { clrId: record.clr_id, type: record.clr_type, attendedAt: record.clr_attended_at, petId: record.pet_id, petName: record.tbl_pets?.pet_name ?? null, lines };
    });
};

// ---------------------------------------------------------------------------------------------
// 2. Borrador: crear, editar y descartar.
// ---------------------------------------------------------------------------------------------

const SALE_IDEMPOTENCY = Object.freeze({
  model: "tbl_sales",
  keyField: "sal_idempotency_key",
  hashField: "sal_idempotency_hash",
  ownerField: "sal_create_by",
  replay: (row) => ({ message: "Venta guardada.", salId: row.sal_id }),
});

/** Comprador: el propietario de la clínica (activo) y, si viene, su mascota. */
const resolveBuyer = async (tx, { buyerType, ownId, petId }, ctx) => {
  if (buyerType === BUYER_TYPES.FINAL_CONSUMER) {
    if (ownId) throw httpError(400, "Un consumidor final no lleva propietario.");
    if (petId) throw httpError(400, "Para cobrar a nombre de una mascota, elige a su propietario como comprador.");
    return { ownId: null, petId: null };
  }
  if (!ownId) throw httpError(400, "Elige el propietario al que se cobra.");
  const owner = await tx.tbl_owners.findFirst({ where: { own_id: ownId, cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { own_id: true } });
  if (!owner) throw notFound("No se encontró el propietario.");
  if (petId) {
    const pet = await tx.tbl_pets.findFirst({ where: { pet_id: petId, cli_id: ctx.cliId }, select: { own_id: true } });
    if (!pet) throw notFound("No se encontró la mascota.");
    if (pet.own_id !== ownId) throw httpError(400, "La mascota no es de ese propietario.");
  }
  return { ownId, petId: petId || null };
};

/**
 * Líneas desde el catálogo (decisiones 3 y 4): la descripción, el precio y el IVA salen del servicio o
 * del producto; cambiar el precio o descontar pide el permiso de descuento. La atención ligada es de la
 * clínica, de la mascota del comprador, cerrada y de un tipo que se cobra.
 */
const resolveLines = async (tx, lines, { ownId, petId, canDiscount, vatResponsible }, ctx) => {
  if (!lines.length) throw httpError(400, "Agrega al menos un servicio o producto.");
  if (lines.length > MAX_LINES) throw httpError(400, `Una venta admite hasta ${MAX_LINES} líneas.`);
  const svcIds = [...new Set(lines.filter((l) => l.kind === LINE_KINDS.SERVICE).map((l) => l.svcId))];
  const prdIds = [...new Set(lines.filter((l) => l.kind === LINE_KINDS.PRODUCT).map((l) => l.prdId))];
  const clrIds = [...new Set(lines.map((l) => l.clrId).filter(Boolean))];
  const pltIds = [...new Set(lines.map((l) => l.pltId).filter(Boolean))];
  const [services, products, records, lots] = await Promise.all([
    svcIds.length ? tx.tbl_services.findMany({ where: { svc_id: { in: svcIds }, cli_id: ctx.cliId } }) : [],
    prdIds.length ? tx.tbl_products.findMany({ where: { prd_id: { in: prdIds }, cli_id: ctx.cliId } }) : [],
    clrIds.length
      ? tx.tbl_clinical_records.findMany({ where: { clr_id: { in: clrIds }, cli_id: ctx.cliId }, select: { clr_id: true, clr_state: true, clr_type: true, pet_id: true, tbl_pets: { select: { own_id: true } } } })
      : [],
    pltIds.length ? tx.tbl_product_lots.findMany({ where: { plt_id: { in: pltIds } }, select: { plt_id: true, prd_id: true } }) : [],
  ]);
  return lines.map((line, index) => {
    const label = `Línea ${index + 1}`;
    let catalog;
    if (line.kind === LINE_KINDS.SERVICE) {
      const service = services.find((s) => s.svc_id === line.svcId);
      if (!service) throw notFound(`${label}: no se encontró el servicio.`);
      if (service.sta_id !== ACTIVE_STATUS) throw httpError(400, `${label}: el servicio ${service.svc_name} está inactivo.`);
      catalog = { description: service.svc_name, price: service.svc_price, vat: service.svc_vat };
    } else {
      const product = products.find((p) => p.prd_id === line.prdId);
      if (!product) throw notFound(`${label}: no se encontró el producto.`);
      if (product.sta_id !== ACTIVE_STATUS) throw httpError(400, `${label}: el producto ${product.prd_name} está inactivo.`);
      if (line.pltId && !lots.some((lot) => lot.plt_id === line.pltId && lot.prd_id === product.prd_id)) throw httpError(400, `${label}: el lote no es de ${product.prd_name}.`);
      catalog = { description: product.prd_name, price: product.prd_sale_price, vat: product.prd_vat };
      if (catalog.price === null && (line.unitPrice === undefined || line.unitPrice === null || line.unitPrice === "")) {
        throw httpError(400, `${label}: ${product.prd_name} no tiene precio de venta. Escríbelo o regístralo en el producto.`);
      }
    }
    if (line.clrId) {
      const record = records.find((r) => r.clr_id === line.clrId);
      if (!record) throw notFound(`${label}: no se encontró la atención.`);
      if (record.clr_state !== "CLOSED" || !CHARGEABLE_RECORD_TYPES.includes(record.clr_type)) throw httpError(400, `${label}: solo se cobran consultas, vacunaciones y desparasitaciones cerradas.`);
      if (!ownId || record.tbl_pets?.own_id !== ownId || (petId && record.pet_id !== petId)) throw httpError(400, `${label}: la atención no es de la mascota del comprador.`);
    }
    const unitPrice = line.unitPrice === undefined || line.unitPrice === null || line.unitPrice === "" ? roundMoney(catalog.price) : roundMoney(line.unitPrice);
    const discount = roundMoney(line.discount || 0);
    const priceChanged = catalog.price === null ? false : !unitPrice.equals(roundMoney(catalog.price));
    if ((priceChanged || discount.greaterThan(0)) && !canDiscount) throw httpError(403, `${label}: no tienes permiso para cambiar precios ni dar descuentos.`);
    const amounts = lineAmounts({ quantity: line.quantity, unitPrice, discount, vat: catalog.vat, vatResponsible });
    if (amounts.error) throw httpError(400, `${label}: ${amounts.error}`);
    return {
      order: index + 1,
      kind: line.kind,
      svcId: line.kind === LINE_KINDS.SERVICE ? line.svcId : null,
      prdId: line.kind === LINE_KINDS.PRODUCT ? line.prdId : null,
      pltId: line.kind === LINE_KINDS.PRODUCT ? line.pltId || null : null,
      clrId: line.clrId || null,
      description: catalog.description,
      quantity: roundMoney(line.quantity),
      unitPrice,
      vat: catalog.vat,
      rate: amounts.rate,
      base: amounts.base,
      vatAmount: amounts.vat,
      total: amounts.total,
      discount: amounts.discount,
    };
  });
};

const lineRow = (line, salId, ctx) => ({
  sln_id: newId(),
  cli_id: ctx.cliId,
  sal_id: salId,
  sln_order: line.order,
  sln_kind: line.kind,
  svc_id: line.svcId,
  prd_id: line.prdId,
  plt_id: line.pltId,
  clr_id: line.clrId,
  sln_description: line.description,
  sln_quantity: line.quantity.toFixed(2),
  sln_unit_price: line.unitPrice.toFixed(2),
  sln_discount: line.discount.toFixed(2),
  sln_vat: line.vat,
  sln_vat_rate: line.rate.toFixed(2),
  sln_base: line.base.toFixed(2),
  sln_vat_amount: line.vatAmount.toFixed(2),
  sln_total: line.total.toFixed(2),
  // Se decide al cobrar, con el lote ya elegido (ck_sale_lines_moves_stock).
  sln_moves_stock: false,
});

const saleColumns = ({ buyerType, notes }, buyer, totals) => ({
  sal_buyer_type: buyerType,
  own_id: buyer.ownId,
  pet_id: buyer.petId,
  sal_notes: notes || null,
  sal_subtotal: totals.subtotal.toFixed(2),
  sal_discount_total: totals.discountTotal.toFixed(2),
  sal_vat_total: totals.vatTotal.toFixed(2),
  sal_total: totals.total.toFixed(2),
});

/** Crea o edita el borrador. Editar reemplaza las líneas; solo una venta abierta se edita. */
export const saveSale = ({ sale, lines, canDiscount, ctx, idempotencyKey }) => {
  const isNew = !sale.salId;
  return runIdempotent({
    target: SALE_IDEMPOTENCY,
    key: isNew ? idempotencyKey : null,
    ownerId: ctx.useId,
    payload: { sale, lines },
    execute: async (idempotencyData) => {
      const { vatResponsible } = await billingContext(ctx);
      const work = async (tx) => {
        if (!isNew) {
          const current = await tx.tbl_sales.findFirst({ where: { sal_id: sale.salId, cli_id: ctx.cliId }, select: { sal_state: true } });
          if (!current) throw notFound(NOT_FOUND);
          if (current.sal_state !== SALE_STATES.OPEN) throw httpError(409, NOT_OPEN);
        }
        const buyer = await resolveBuyer(tx, sale, ctx);
        const resolved = await resolveLines(tx, lines, { ...buyer, canDiscount, vatResponsible }, ctx);
        const totals = saleTotals(resolved.map((l) => ({ base: l.base, discount: l.discount, vat: l.vatAmount, total: l.total })));
        if (!totals.total.greaterThan(0)) throw httpError(400, "El total de la venta debe ser mayor que cero.");
        const salId = isNew ? newId() : sale.salId;
        if (isNew) {
          await tx.tbl_sales.create({
            data: { sal_id: salId, cli_id: ctx.cliId, ...saleColumns(sale, buyer, totals), sal_create_by: ctx.useId, sal_update_by: ctx.useId, ...idempotencyData },
          });
        } else {
          await tx.tbl_sale_lines.deleteMany({ where: { sal_id: salId, cli_id: ctx.cliId } });
          await tx.tbl_sales.update({ where: { sal_id: salId }, data: { ...saleColumns(sale, buyer, totals), sal_update_by: ctx.useId } });
        }
        await tx.tbl_sale_lines.createMany({ data: resolved.map((line) => lineRow(line, salId, ctx)) });
        return { message: "Venta guardada.", salId };
      };
      return isNew ? withTransaction(work) : withLockedTransaction({ VENTA: sale.salId }, work);
    },
  });
};

export const discardSale = async ({ salId, reason, ctx }) =>
  withLockedTransaction({ VENTA: salId }, async (tx) => {
    const current = await tx.tbl_sales.findFirst({ where: { sal_id: salId, cli_id: ctx.cliId }, select: { sal_state: true } });
    if (!current) throw notFound(NOT_FOUND);
    if (current.sal_state !== SALE_STATES.OPEN) throw httpError(409, NOT_OPEN);
    await tx.tbl_sales.update({
      where: { sal_id: salId },
      data: { sal_state: SALE_STATES.DISCARDED, sal_discarded_at: new Date(), sal_discarded_by: ctx.useId, sal_discard_reason: reason, sal_update_by: ctx.useId },
    });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.SALE,
      recordId: salId,
      operation: AUDIT_OPERATIONS.CANCEL,
      ctx,
      changes: [
        { field: "estado", oldValue: SALE_STATES.OPEN, newValue: SALE_STATES.DISCARDED },
        { field: "motivo", oldValue: null, newValue: reason },
      ],
    });
    return { message: "Venta descartada." };
  });

// ---------------------------------------------------------------------------------------------
// 3. Cobrar (decisiones 5, 7, 8, 10 y 12).
// ---------------------------------------------------------------------------------------------

const CONFIRM_IDEMPOTENCY = Object.freeze({
  model: "tbl_sales",
  keyField: "sal_confirm_idempotency_key",
  hashField: "sal_confirm_idempotency_hash",
  ownerField: "sal_paid_by",
  replay: (row) => ({ message: "Venta cobrada.", salId: row.sal_id, number: documentLabel(row.sal_doc_prefix, row.sal_doc_number) }),
});

/** Primer lote (FEFO) con la cantidad completa, vigente y con stock. */
const pickLot = async (tx, line, today, ctx) => {
  const lots = (await lotsWithStock(tx, [line.prd_id], ctx)).filter((lot) => lot.stock.greaterThan(0) && !isExpired(lot, today));
  const sorted = fefoSort(lots);
  const enough = sorted.find((lot) => lot.stock.greaterThanOrEqualTo(line.sln_quantity));
  if (enough) return enough.plt_id;
  const available = sorted.reduce((acc, lot) => acc.plus(lot.stock), toMoney(0));
  if (available.greaterThanOrEqualTo(line.sln_quantity)) {
    throw httpError(409, `${line.sln_description}: ningún lote tiene ${line.sln_quantity.toFixed(2)} unidades. Divide la línea por lote.`);
  }
  throw httpError(409, `${line.sln_description}: solo hay ${available.toFixed(2)} unidades disponibles.`);
};

/** Productos de una vacunación o una desparasitación ya descontados al cerrarla (no se descuentan otra vez al cobrar). */
const vaccinationLots = async (tx, lines) => {
  const clrIds = [...new Set(lines.filter((l) => l.sln_kind === LINE_KINDS.PRODUCT && l.clr_id).map((l) => l.clr_id))];
  if (!clrIds.length) return new Map();
  const query = { where: { clr_id: { in: clrIds }, plt_id: { not: null } }, select: { clr_id: true, plt_id: true, tbl_product_lots: { select: { prd_id: true } } } };
  const [vaccinations, dewormings] = await Promise.all([tx.tbl_vaccinations.findMany(query), tx.tbl_dewormings.findMany(query)]);
  return new Map([...(vaccinations ?? []), ...(dewormings ?? [])].map((row) => [row.clr_id, { pltId: row.plt_id, prdId: row.tbl_product_lots?.prd_id }]));
};

export const confirmSale = async ({ salId, payments, ctx, idempotencyKey }) => {
  const result = await runIdempotent({
    target: CONFIRM_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { salId, payments },
    execute: async (idempotencyData) => {
      const settings = await billingContext(ctx);
      const session = await requireOpenSession(ctx);
      const resolution = await requireActiveResolution(saleResolutionType(settings.mode), ctx);
      const preview = await prisma.tbl_sales.findFirst({ where: { sal_id: salId, cli_id: ctx.cliId }, select: { sal_state: true } });
      if (!preview) throw notFound(NOT_FOUND);
      if (preview.sal_state !== SALE_STATES.OPEN) throw httpError(409, preview.sal_state === SALE_STATES.PAID ? "La venta ya se cobró." : NOT_OPEN);
      const prdIds = [
        ...new Set((await prisma.tbl_sale_lines.findMany({ where: { sal_id: salId, cli_id: ctx.cliId, sln_kind: LINE_KINDS.PRODUCT }, select: { prd_id: true } })).map((l) => l.prd_id)),
      ];
      const locks = { TURNO_CAJA: session.csh_id, VENTA: salId, RESOLUCION_FACTURACION: resolution.irs_id, ...(prdIds.length ? { PRODUCTO: prdIds } : {}) };

      return withLockedTransaction(locks, async (tx) => {
        await assertSessionStillOpen(tx, session.csh_id, ctx);
        const sale = await tx.tbl_sales.findFirst({
          where: { sal_id: salId, cli_id: ctx.cliId },
          include: { tbl_sale_lines: { orderBy: { sln_order: "asc" } }, tbl_owners: true },
        });
        if (sale.sal_state !== SALE_STATES.OPEN) throw httpError(409, sale.sal_state === SALE_STATES.PAID ? "La venta ya se cobró." : NOT_OPEN);
        const lines = sale.tbl_sale_lines;
        if (!lines.length) throw httpError(400, "La venta no tiene líneas.");
        if (lines.some((l) => l.sln_kind === LINE_KINDS.PRODUCT && !prdIds.includes(l.prd_id))) throw httpError(409, "La venta cambió mientras cobrabas. Intenta de nuevo.");

        const electronic = settings.mode === DOC_MODES.ELECTRONIC;
        if (electronic && sale.sal_buyer_type === BUYER_TYPES.OWNER) {
          const missing = missingBuyerData(sale.tbl_owners);
          if (missing.length) throw httpError(409, `Para facturarle al propietario falta ${missing.join(", ")}. Complétalo en su ficha o cobra como consumidor final.`);
        }

        // Atenciones: una se cobra una sola vez (uq_sale_lines_charged_attention lo sostiene en la BD).
        const clrIds = [...new Set(lines.map((l) => l.clr_id).filter(Boolean))];
        if (clrIds.length) {
          const charged = await tx.tbl_sale_lines.findFirst({ where: { cli_id: ctx.cliId, sln_charged_clr: { in: clrIds } }, select: { sln_id: true } });
          if (charged) throw httpError(409, ALREADY_CHARGED);
        }

        // Recalcula con el IVA vigente: si la clínica cambió de régimen desde que se armó el borrador.
        const today = await clinicToday(ctx.cliId, tx);
        const vaccinated = await vaccinationLots(tx, lines);
        const chargedSeen = new Set();
        const updates = [];
        for (const line of lines) {
          const amounts = lineAmounts({ quantity: line.sln_quantity, unitPrice: line.sln_unit_price, discount: line.sln_discount, vat: line.sln_vat, vatResponsible: settings.vatResponsible });
          if (amounts.error) throw httpError(400, `${line.sln_description}: ${amounts.error}`);
          const vaccine = line.clr_id ? vaccinated.get(line.clr_id) : null;
          const movesStock = line.sln_kind === LINE_KINDS.PRODUCT && !(vaccine && vaccine.prdId === line.prd_id);
          let pltId = line.plt_id;
          if (line.sln_kind === LINE_KINDS.PRODUCT && !pltId) pltId = movesStock ? await pickLot(tx, line, today, ctx) : vaccine.pltId;
          const chargedClr = line.clr_id && !chargedSeen.has(line.clr_id) ? line.clr_id : null;
          if (chargedClr) chargedSeen.add(chargedClr);
          updates.push({ line, amounts, movesStock, pltId, chargedClr });
        }
        const totals = saleTotals(updates.map((u) => u.amounts));
        if (!totals.total.greaterThan(0)) throw httpError(400, "El total de la venta debe ser mayor que cero.");
        const paid = checkPayments(payments, totals.total);
        if (paid.error) throw httpError(400, paid.error);

        const numbering = await nextDocumentNumber(tx, resolution.irs_id, ctx);
        const number = documentLabel(numbering.prefix, numbering.number);
        const docType = electronic ? "INVOICE" : "RECEIPT";

        for (const { line, amounts, movesStock, pltId, chargedClr } of updates) {
          await tx.tbl_sale_lines.update({
            where: { sln_id: line.sln_id },
            data: {
              plt_id: pltId,
              sln_vat_rate: amounts.rate.toFixed(2),
              sln_base: amounts.base.toFixed(2),
              sln_vat_amount: amounts.vat.toFixed(2),
              sln_total: amounts.total.toFixed(2),
              sln_moves_stock: movesStock,
              sln_charged_clr: chargedClr,
            },
          });
          if (movesStock) await registerSaleExit(tx, { prdId: line.prd_id, pltId, quantity: line.sln_quantity.toFixed(2), salId }, ctx);
        }
        await tx.tbl_sales.update({
          where: { sal_id: salId },
          data: {
            sal_state: SALE_STATES.PAID,
            sal_doc_type: docType,
            irs_id: numbering.irsId,
            sal_doc_prefix: numbering.prefix,
            sal_doc_number: numbering.number,
            sal_subtotal: totals.subtotal.toFixed(2),
            sal_discount_total: totals.discountTotal.toFixed(2),
            sal_vat_total: totals.vatTotal.toFixed(2),
            sal_total: totals.total.toFixed(2),
            sal_change: paid.change.toFixed(2),
            csh_id: session.csh_id,
            sal_paid_at: new Date(),
            sal_paid_by: ctx.useId,
            sal_update_by: ctx.useId,
            ...idempotencyData,
          },
        });
        await tx.tbl_sale_payments.createMany({
          data: payments.map((p) => ({
            spy_id: newId(),
            sal_id: salId,
            csh_id: session.csh_id,
            spy_method: p.method,
            spy_amount: roundMoney(p.amount).toFixed(2),
            spy_reference: p.reference || null,
            spy_create_by: ctx.useId,
          })),
        });
        let edcId = null;
        if (electronic) {
          edcId = newId();
          await tx.tbl_electronic_documents.create({
            data: { edc_id: edcId, cli_id: ctx.cliId, edc_type: DOC_TYPES.INVOICE, sal_id: salId, edc_number: number, edc_status: DOC_STATUSES.PENDING, edc_provider: settings.provider },
          });
        }
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.SALE,
          recordId: salId,
          operation: AUDIT_OPERATIONS.CONFIRM,
          ctx,
          changes: [
            { field: "estado", oldValue: SALE_STATES.OPEN, newValue: SALE_STATES.PAID },
            { field: "documento", oldValue: null, newValue: number },
            { field: "total", oldValue: null, newValue: totals.total.toFixed(2) },
          ],
        });
        return { message: "Venta cobrada.", salId, number, change: paid.change.toFixed(2), edcId };
      });
    },
  });
  // Fuera de la transacción y de la idempotencia (ASYNC_OPERATION): el envío no cambia que la venta esté pagada.
  if (result.edcId) {
    const sent = await dispatchQuietly(result.edcId, ctx);
    return { ...result, documentStatus: sent?.status ?? DOC_STATUSES.PENDING };
  }
  return result;
};
