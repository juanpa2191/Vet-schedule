// Movimientos del inventario (ADR-0016): entradas de compra, salidas, ajustes y bajas, y su historial.
// Los movimientos son solo de inserción; el stock de un lote es su suma y nunca queda negativo: toda
// salida bloquea el PRODUCTO, recalcula bajo el bloqueo y rechaza la que lo deje negativo (decisión 5).
// Las funciones que reciben `tx` las usan la vacunación y la desparasitación dentro de su propia transacción
// (CROSS_MODULE_OPERATION, regla 2).
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { containsFilter, dateRangeFilter, filtersWhere, idFilter, paginate } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { dateOnlyToDate, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { lotStocks } from "../products/products.service.js";
import { productLabel, UNIT_PLURALS } from "../products/productsTerms.js";
import {
  ADJUSTMENT_TYPES,
  decimalText,
  EXIT_TYPES,
  isExpired,
  isInbound,
  lotLabel,
  MOVEMENT_TYPES,
  signedQuantity,
  stockProblem,
  sumQuantities,
  toDecimal,
} from "./stockMovementsTerms.js";

/** "0,5": cantidad para leer en un mensaje, sin ceros de más y con coma decimal. */
const readable = (value) => toDecimal(value).toString().replace(".", ",");

const ENTRY_NOT_FOUND = "No se encontró la entrada.";
const PRODUCT_NOT_FOUND = "No se encontró el producto.";
const LOT_NOT_FOUND = "No se encontró el lote del producto.";

/** Stock del lote bajo el bloqueo del producto (Decimal). */
export const lotStock = async (tx, pltId, ctx) => (await lotStocks(tx, { cli_id: ctx.cliId, plt_id: pltId })).get(pltId) ?? toDecimal(0);

const loadProduct = async (tx, prdId, ctx) => {
  const product = await tx.tbl_products.findFirst({ where: { prd_id: prdId, cli_id: ctx.cliId } });
  if (!product) throw notFound(PRODUCT_NOT_FOUND);
  return product;
};

const loadLot = async (tx, pltId, prdId) => {
  const lot = await tx.tbl_product_lots.findFirst({ where: { plt_id: pltId, prd_id: prdId } });
  if (!lot) throw notFound(LOT_NOT_FOUND);
  return lot;
};

/** Inserta un movimiento con el signo de su tipo. */
const insertMovement = (
  tx,
  { prdId, pltId, type, quantity, reason = null, senId = null, clrId = null, salId = null, cntId = null, unitCost = null },
  ctx,
  idempotencyData = {}
) =>
  tx.tbl_stock_movements.create({
    data: {
      smv_id: newId(),
      cli_id: ctx.cliId,
      prd_id: prdId,
      plt_id: pltId,
      smv_type: type,
      smv_quantity: signedQuantity(type, quantity),
      smv_unit_cost: unitCost,
      smv_reason: reason,
      sen_id: senId,
      clr_id: clrId,
      sal_id: salId,
      cnt_id: cntId,
      smv_create_by: ctx.useId,
      ...idempotencyData,
    },
  });

/** Salida de un lote: el producto ya está bloqueado; valida el stock recalculado (DOM-15). */
const takeFromLot = async (tx, { product, lot, type, quantity, reason, clrId, salId = null }, ctx, idempotencyData) => {
  const available = await lotStock(tx, lot.plt_id, ctx);
  const problem = stockProblem(available, quantity, lot);
  // En una venta se cobran varios productos: el mensaje nombra cuál no alcanza.
  if (problem) throw httpError(409, type === MOVEMENT_TYPES.SALE ? `${product.prd_name}: ${problem}` : problem);
  await insertMovement(tx, { prdId: product.prd_id, pltId: lot.plt_id, type, quantity, reason, clrId, salId }, ctx, idempotencyData);
};

// ---------------------------------------------------------------------------------------------
// 1. Para la vacunación (ADR-0016, decisión 8), siempre dentro de su withLockedTransaction.
// ---------------------------------------------------------------------------------------------

/** Descuenta una unidad del lote al cerrar la vacunación. El `tx` ya bloqueó el PRODUCTO del lote. */
export const registerVaccinationExit = async (tx, { prdId, pltId, clrId }, ctx) => {
  const product = await loadProduct(tx, prdId, ctx);
  const lot = await loadLot(tx, pltId, prdId);
  await takeFromLot(tx, { product, lot, type: MOVEMENT_TYPES.VACCINATION, quantity: "1", reason: null, clrId }, ctx, {});
};

/**
 * Devuelve lo que un registro clínico descontó (`exitType`) con movimientos `voidType`: por cada lote con
 * salida neta, uno por esa cantidad. Solo suma, así que no necesita el bloqueo del producto.
 */
const reverseRecordExits = async (tx, { clrId, reason, exitType, voidType }, ctx) => {
  const movements = await tx.tbl_stock_movements.findMany({
    where: { cli_id: ctx.cliId, clr_id: clrId, smv_type: { in: [exitType, voidType] } },
    select: { prd_id: true, plt_id: true, smv_quantity: true },
  });
  const byLot = new Map();
  for (const m of movements) {
    const current = byLot.get(m.plt_id) ?? { prdId: m.prd_id, values: [] };
    current.values.push(m.smv_quantity);
    byLot.set(m.plt_id, current);
  }
  for (const [pltId, { prdId, values }] of byLot) {
    const net = sumQuantities(values);
    if (net.lessThan(0)) {
      await insertMovement(tx, { prdId, pltId, type: voidType, quantity: net.abs().toFixed(2), reason, clrId }, ctx);
    }
  }
};

/** Devuelve lo que una vacunación descontó (anulación o corrección del lote). */
export const reverseVaccinationExits = (tx, { clrId, reason }, ctx) =>
  reverseRecordExits(tx, { clrId, reason, exitType: MOVEMENT_TYPES.VACCINATION, voidType: MOVEMENT_TYPES.VACCINATION_VOID }, ctx);

// ---------------------------------------------------------------------------------------------
// 1a. Para la desparasitación (ADR-0021, decisión 5), dentro de su withLockedTransaction.
// ---------------------------------------------------------------------------------------------

/**
 * Descuenta la cantidad usada al cerrar la desparasitación. El `tx` ya bloqueó el PRODUCTO del lote; sin
 * existencias suficientes, 409 con lo que hay y lo registrado ("El lote L-1 tiene 0,5 tabletas; registraste 1.").
 */
export const registerDewormingExit = async (tx, { prdId, pltId, clrId, quantity }, ctx) => {
  const product = await loadProduct(tx, prdId, ctx);
  const lot = await loadLot(tx, pltId, prdId);
  const available = await lotStock(tx, lot.plt_id, ctx);
  if (available.lessThan(toDecimal(quantity))) {
    const unit = UNIT_PLURALS[product.prd_unit] ?? "unidades";
    const name = lot.plt_is_default ? product.prd_name : `El lote ${lotLabel(lot)}`;
    throw httpError(409, `${name} tiene ${readable(available)} ${unit}; registraste ${readable(quantity)}.`);
  }
  await insertMovement(tx, { prdId, pltId, type: MOVEMENT_TYPES.DEWORMING, quantity, clrId }, ctx);
};

/** Devuelve lo que una desparasitación descontó (anulación o corrección del lote o de la cantidad). */
export const reverseDewormingExits = (tx, { clrId, reason }, ctx) =>
  reverseRecordExits(tx, { clrId, reason, exitType: MOVEMENT_TYPES.DEWORMING, voidType: MOVEMENT_TYPES.DEWORMING_VOID }, ctx);

// ---------------------------------------------------------------------------------------------
// 1b. Para la caja (ADR-0017, decisión 8), dentro de la transacción del cobro o de la nota crédito.
// ---------------------------------------------------------------------------------------------

/**
 * Salida por venta: el `tx` ya bloqueó el PRODUCTO. Revalida el stock del lote; un lote vencido no se
 * vende (solo sale por baja).
 */
export const registerSaleExit = async (tx, { prdId, pltId, quantity, salId }, ctx) => {
  const product = await loadProduct(tx, prdId, ctx);
  const lot = await loadLot(tx, pltId, prdId);
  if (isExpired(lot, await clinicToday(ctx.cliId, tx))) throw httpError(409, `El lote ${lot.plt_number} de ${product.prd_name} está vencido: elige otro lote.`);
  await takeFromLot(tx, { product, lot, type: MOVEMENT_TYPES.SALE, quantity, reason: null, clrId: null, salId }, ctx, {});
};

/** Devolución de una nota crédito: vuelve al lote vendido. Solo suma, así que no necesita el bloqueo. */
export const registerSaleReturn = (tx, { prdId, pltId, quantity, cntId, reason }, ctx) =>
  insertMovement(tx, { prdId, pltId, type: MOVEMENT_TYPES.SALE_RETURN, quantity, reason, cntId }, ctx);

// ---------------------------------------------------------------------------------------------
// 2. Entradas de compra (decisión 6).
// ---------------------------------------------------------------------------------------------

const ENTRY_IDEMPOTENCY = Object.freeze({
  model: "tbl_stock_entries",
  keyField: "sen_idempotency_key",
  hashField: "sen_idempotency_hash",
  ownerField: "sen_create_by",
  replay: (row) => ({ message: "Entrada registrada.", senId: row.sen_id }),
});

/** Lote de la línea: el interno si el producto no maneja lotes; si no, el del número y vencimiento (o uno nuevo). */
const lotForLine = async (tx, product, line, today, ctx) => {
  if (!product.prd_tracks_lots) {
    if (line.lotNumber || line.expiryDate) throw httpError(400, `${product.prd_name} no maneja lotes: deja vacíos el lote y el vencimiento.`);
    const lot = await tx.tbl_product_lots.findFirst({ where: { prd_id: product.prd_id, plt_is_default: true } });
    if (!lot) throw httpError(500, `${product.prd_name} no tiene su lote interno.`);
    return lot;
  }
  if (!line.lotNumber || !line.expiryDate) throw httpError(400, `${product.prd_name} maneja lotes: escribe el lote y su vencimiento.`);
  if (line.expiryDate < today) throw httpError(400, `El lote ${line.lotNumber} de ${product.prd_name} ya está vencido.`);
  const expiry = dateOnlyToDate(line.expiryDate);
  const existing = await tx.tbl_product_lots.findFirst({ where: { prd_id: product.prd_id, plt_number: line.lotNumber, plt_expiry_date: expiry } });
  if (existing) return existing;
  const lot = { plt_id: newId(), prd_id: product.prd_id, plt_number: line.lotNumber, plt_expiry_date: expiry, plt_is_default: false, plt_create_by: ctx.useId };
  await tx.tbl_product_lots.create({ data: lot });
  return lot;
};

/**
 * Inserta la entrada, sus lotes y una línea ENTRY por línea, con su bitácora, dentro de `tx`. Quien llama
 * ya bloqueó los productos y los pasa activos en `products` (Map prd_id → fila). Lo usan el alta de una
 * entrada y la carga del inventario inicial desde Excel (`extraChanges` agrega el archivo a la bitácora).
 */
export const insertEntry = async (tx, { entry, lines, products, today, extraChanges = [] }, ctx, idempotencyData = {}) => {
  const senId = newId();
  await tx.tbl_stock_entries.create({
    data: {
      sen_id: senId,
      cli_id: ctx.cliId,
      sen_date: dateOnlyToDate(entry.date),
      sen_supplier: entry.supplier,
      sen_supplier_tax_id: entry.supplierTaxId || null,
      sen_invoice_number: entry.invoiceNumber || null,
      sen_notes: entry.notes || null,
      sen_create_by: ctx.useId,
      sen_update_by: ctx.useId,
      ...idempotencyData,
    },
  });
  const seenLots = new Set();
  for (const line of lines) {
    const product = products.get(line.prdId);
    const lot = await lotForLine(tx, product, line, today, ctx);
    if (seenLots.has(lot.plt_id)) throw httpError(400, `${product.prd_name} está repetido con el mismo lote en la entrada.`);
    seenLots.add(lot.plt_id);
    await insertMovement(
      tx,
      { prdId: product.prd_id, pltId: lot.plt_id, type: MOVEMENT_TYPES.ENTRY, quantity: line.quantity, senId, unitCost: decimalText(line.unitCost) },
      ctx
    );
  }
  await writeAudit(tx, {
    entity: AUDIT_ENTITIES.STOCK_ENTRY,
    recordId: senId,
    operation: AUDIT_OPERATIONS.CREATE,
    ctx,
    changes: [
      { field: "proveedor", oldValue: null, newValue: entry.supplier },
      { field: "factura", oldValue: null, newValue: entry.invoiceNumber || null },
      { field: "lineas", oldValue: null, newValue: String(lines.length) },
      ...extraChanges,
    ],
  });
  return senId;
};

export const createEntry = ({ entry, lines, ctx, idempotencyKey }) => {
  const prdIds = [...new Set(lines.map((line) => line.prdId))];
  return runIdempotent({
    target: ENTRY_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { entry, lines },
    execute: (idempotencyData) =>
      withLockedTransaction({ PRODUCTO: prdIds }, async (tx) => {
        const today = await clinicToday(ctx.cliId, tx);
        if (entry.date > today) throw httpError(400, "La fecha de la entrada no puede ser futura.");
        const products = new Map();
        for (const prdId of prdIds) {
          const product = await loadProduct(tx, prdId, ctx);
          if (product.sta_id !== ACTIVE_STATUS) throw httpError(400, `${product.prd_name} está inactivo: actívalo antes de registrar su entrada.`);
          products.set(prdId, product);
        }
        const senId = await insertEntry(tx, { entry, lines, products, today }, ctx, idempotencyData);
        return { message: "Entrada registrada.", senId };
      }),
  });
};

const VOID_IDEMPOTENCY = Object.freeze({
  model: "tbl_stock_entries",
  keyField: "sen_void_idempotency_key",
  hashField: "sen_void_idempotency_hash",
  ownerField: "sen_voided_by",
  replay: () => ({ message: "Entrada anulada." }),
});

/**
 * Anula una entrada completa, con motivo, si ningún lote queda negativo. Las líneas no cambian: se leen
 * antes para saber qué productos bloquear, y tomado el bloqueo se verifica el estado de la entrada.
 */
export const voidEntry = async ({ senId, reason, ctx, idempotencyKey }) => {
  const lines = await prisma.tbl_stock_movements.findMany({ where: { cli_id: ctx.cliId, sen_id: senId, smv_type: MOVEMENT_TYPES.ENTRY }, select: { prd_id: true } });
  const prdIds = [...new Set(lines.map((line) => line.prd_id))];
  return runIdempotent({
    target: VOID_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { senId, reason },
    execute: (idempotencyData) =>
      withLockedTransaction(prdIds.length ? { PRODUCTO: prdIds, ENTRADA_INVENTARIO: senId } : { ENTRADA_INVENTARIO: senId }, async (tx) => {
        const entry = await tx.tbl_stock_entries.findFirst({ where: { sen_id: senId, cli_id: ctx.cliId } });
        if (!entry) throw notFound(ENTRY_NOT_FOUND);
        if (entry.sen_state !== "ACTIVE") throw httpError(409, "La entrada ya está anulada.");
        const movements = await tx.tbl_stock_movements.findMany({
          where: { cli_id: ctx.cliId, sen_id: senId, smv_type: MOVEMENT_TYPES.ENTRY },
          include: { tbl_product_lots: true, tbl_products: { select: { prd_name: true } } },
        });
        for (const movement of movements) {
          const available = await lotStock(tx, movement.plt_id, ctx);
          if (available.lessThan(toDecimal(movement.smv_quantity))) {
            const lotPart = movement.tbl_product_lots.plt_is_default ? "" : `del lote ${movement.tbl_product_lots.plt_number} `;
            throw httpError(
              409,
              `No se puede anular: ${lotPart}de ${movement.tbl_products.prd_name} quedan ${available.toFixed(2)} y la entrada trajo ${toDecimal(movement.smv_quantity).toFixed(2)}.`
            );
          }
        }
        for (const movement of movements) {
          await insertMovement(
            tx,
            { prdId: movement.prd_id, pltId: movement.plt_id, type: MOVEMENT_TYPES.ENTRY_VOID, quantity: movement.smv_quantity.toString(), reason, senId },
            ctx
          );
        }
        await tx.tbl_stock_entries.update({
          where: { sen_id: senId },
          data: { sen_state: "VOIDED", sen_voided_at: new Date(), sen_voided_by: ctx.useId, sen_void_reason: reason, sen_update_by: ctx.useId, ...idempotencyData },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.STOCK_ENTRY,
          recordId: senId,
          operation: AUDIT_OPERATIONS.VOID,
          ctx,
          changes: [{ field: "motivo", oldValue: null, newValue: reason }],
        });
        return { message: "Entrada anulada." };
      }),
  });
};

// ---------------------------------------------------------------------------------------------
// 3. Salidas, ajustes y bajas (decisión 7).
// ---------------------------------------------------------------------------------------------

const MOVEMENT_IDEMPOTENCY = Object.freeze({
  model: "tbl_stock_movements",
  keyField: "smv_idempotency_key",
  hashField: "smv_idempotency_hash",
  ownerField: "smv_create_by",
  replay: () => ({ message: "Movimiento registrado." }),
});

/** Registro clínico opcional de un uso en paciente: de la clínica y no anulado. */
const assertRecord = async (tx, clrId, ctx) => {
  if (!clrId) return;
  const record = await tx.tbl_clinical_records.findFirst({ where: { clr_id: clrId, cli_id: ctx.cliId }, select: { clr_state: true } });
  if (!record) throw notFound("No se encontró el registro clínico.");
  if (record.clr_state === "VOIDED") throw httpError(400, "El registro clínico está anulado.");
};

/**
 * Un movimiento manual sobre un lote: salida (uso, consumo, entrega), ajuste o baja. Las salidas validan
 * el stock bajo el bloqueo; un lote vencido solo sale por baja.
 */
const recordMovement = ({ prdId, pltId, type, quantity, reason, clrId, ctx, idempotencyKey, audited }) =>
  runIdempotent({
    target: MOVEMENT_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { prdId, pltId, type, quantity, reason, clrId },
    execute: (idempotencyData) =>
      withLockedTransaction({ PRODUCTO: prdId }, async (tx) => {
        const product = await loadProduct(tx, prdId, ctx);
        const lot = await loadLot(tx, pltId, prdId);
        if (type === MOVEMENT_TYPES.PATIENT_USE) await assertRecord(tx, clrId, ctx);
        if (isInbound(type)) {
          await insertMovement(tx, { prdId, pltId, type, quantity, reason }, ctx, idempotencyData);
        } else {
          if (type !== MOVEMENT_TYPES.WRITE_OFF && isExpired(lot, await clinicToday(ctx.cliId, tx))) {
            throw httpError(409, `El lote ${lot.plt_number} está vencido: solo sale por baja.`);
          }
          await takeFromLot(tx, { product, lot, type, quantity, reason, clrId: type === MOVEMENT_TYPES.PATIENT_USE ? clrId : null }, ctx, idempotencyData);
        }
        if (audited) {
          await writeAudit(tx, {
            entity: AUDIT_ENTITIES.STOCK_MOVEMENT,
            recordId: prdId,
            operation: AUDIT_OPERATIONS.CREATE,
            ctx,
            changes: [
              { field: "tipo", oldValue: null, newValue: type },
              { field: "lote", oldValue: null, newValue: lotLabel(lot) },
              { field: "cantidad", oldValue: null, newValue: signedQuantity(type, quantity) },
              { field: "motivo", oldValue: null, newValue: reason },
            ],
          });
        }
        return { message: "Movimiento registrado." };
      }),
  });

export const createExit = ({ type, ...input }) => {
  if (!EXIT_TYPES.includes(type)) throw httpError(400, "Tipo de salida inválido.");
  return recordMovement({ ...input, type, reason: input.reason || null, clrId: input.clrId || null, audited: false });
};

export const createAdjustment = ({ type, ...input }) => {
  if (!ADJUSTMENT_TYPES.includes(type)) throw httpError(400, "Tipo de ajuste inválido.");
  return recordMovement({ ...input, type, clrId: null, audited: true });
};

// ---------------------------------------------------------------------------------------------
// 4. Consultas.
// ---------------------------------------------------------------------------------------------

const MOVEMENT_SELECT = Object.freeze({
  smv_id: true,
  smv_type: true,
  smv_quantity: true,
  smv_unit_cost: true,
  smv_reason: true,
  smv_create_at: true,
  sen_id: true,
  clr_id: true,
  sal_id: true,
  cnt_id: true,
  created_by_user: USER_NAME_SELECT,
  tbl_products: { select: { prd_id: true, prd_name: true, prd_presentation: true, prd_unit: true } },
  tbl_product_lots: { select: { plt_id: true, plt_number: true, plt_expiry_date: true, plt_is_default: true } },
  tbl_clinical_records: { select: { tbl_pets: { select: { pet_name: true } } } },
  tbl_stock_entries: { select: { sen_supplier: true, sen_invoice_number: true } },
  tbl_sales: { select: { sal_doc_prefix: true, sal_doc_number: true } },
  tbl_credit_notes: { select: { cnt_doc_prefix: true, cnt_doc_number: true } },
});

const movementDto = (row) => ({
  smvId: row.smv_id,
  type: row.smv_type,
  quantity: toDecimal(row.smv_quantity).toFixed(2),
  unitCost: decimalText(row.smv_unit_cost?.toString()),
  reason: row.smv_reason,
  createdAt: row.smv_create_at,
  createdByName: userFullName(row.created_by_user),
  prdId: row.tbl_products.prd_id,
  productName: productLabel(row.tbl_products),
  unit: row.tbl_products.prd_unit,
  pltId: row.tbl_product_lots.plt_id,
  lot: lotLabel(row.tbl_product_lots),
  lotExpiry: toDateOnly(row.tbl_product_lots.plt_expiry_date),
  senId: row.sen_id,
  supplier: row.tbl_stock_entries?.sen_supplier ?? null,
  clrId: row.clr_id,
  petName: row.tbl_clinical_records?.tbl_pets?.pet_name ?? null,
  salId: row.sal_id,
  saleNumber: row.tbl_sales?.sal_doc_number ? `${row.tbl_sales.sal_doc_prefix}-${row.tbl_sales.sal_doc_number}` : null,
  cntId: row.cnt_id,
  creditNoteNumber: row.tbl_credit_notes ? `${row.tbl_credit_notes.cnt_doc_prefix}-${row.tbl_credit_notes.cnt_doc_number}` : null,
});

/** Historial (kárdex): lo más reciente primero, con filtros por producto, tipo y fechas. */
export const paginationMovements = async ({ prdId, type, from, to, first, rows, page, limit }, ctx) => {
  const where = filtersWhere({ cli_id: ctx.cliId }, [idFilter("prd_id", prdId), type ? { smv_type: type } : null, dateRangeFilter("smv_create_at", from, to)]);
  const result = await paginate(
    prisma.tbl_stock_movements,
    { where, select: MOVEMENT_SELECT, orderBy: [{ smv_create_at: "desc" }, { smv_id: "desc" }] },
    { first, rows, page, limit }
  );
  return { ...result, results: result.results.map(movementDto) };
};

const ENTRY_SELECT = Object.freeze({
  sen_id: true,
  sen_date: true,
  sen_supplier: true,
  sen_supplier_tax_id: true,
  sen_invoice_number: true,
  sen_notes: true,
  sen_state: true,
  sen_voided_at: true,
  sen_void_reason: true,
  sen_create_at: true,
  created_by_user: USER_NAME_SELECT,
  voided_by_user: USER_NAME_SELECT,
  _count: { select: { tbl_stock_movements: { where: { smv_type: MOVEMENT_TYPES.ENTRY } } } },
});

const entryDto = (row) => ({
  senId: row.sen_id,
  date: toDateOnly(row.sen_date),
  supplier: row.sen_supplier,
  supplierTaxId: row.sen_supplier_tax_id,
  invoiceNumber: row.sen_invoice_number,
  notes: row.sen_notes,
  state: row.sen_state,
  voidedAt: row.sen_voided_at,
  voidReason: row.sen_void_reason,
  voidedByName: userFullName(row.voided_by_user),
  createdAt: row.sen_create_at,
  createdByName: userFullName(row.created_by_user),
  linesCount: row._count.tbl_stock_movements,
});

export const paginationEntries = async ({ state, search, from, to, first, rows, page, limit }, ctx) => {
  const where = filtersWhere({ cli_id: ctx.cliId }, [
    state ? { sen_state: state } : null,
    search ? { OR: [containsFilter("sen_supplier", search), containsFilter("sen_invoice_number", search)] } : null,
    dateRangeFilter("sen_date", from, to),
  ]);
  const result = await paginate(prisma.tbl_stock_entries, { where, select: ENTRY_SELECT, orderBy: [{ sen_date: "desc" }, { sen_id: "desc" }] }, { first, rows, page, limit });
  return { ...result, results: result.results.map(entryDto) };
};

/** Detalle de una entrada con sus líneas (los movimientos ENTRY). */
export const getEntry = async (senId, ctx) => {
  const row = await prisma.tbl_stock_entries.findFirst({ where: { sen_id: senId, cli_id: ctx.cliId }, select: ENTRY_SELECT });
  if (!row) throw notFound(ENTRY_NOT_FOUND);
  const lines = await prisma.tbl_stock_movements.findMany({
    where: { cli_id: ctx.cliId, sen_id: senId, smv_type: MOVEMENT_TYPES.ENTRY },
    select: MOVEMENT_SELECT,
    orderBy: [{ smv_create_at: "asc" }, { smv_id: "asc" }],
  });
  return { ...entryDto(row), lines: lines.map(movementDto) };
};
