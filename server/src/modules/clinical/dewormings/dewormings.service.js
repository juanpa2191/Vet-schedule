// Desparasitación (ADR-0021): subtipo DEWORMING de la historia clínica, con la forma de la vacunación
// (ADR-0011). Usa las funciones de la base (ADR-0009) dentro de su propia transacción
// (CROSS_MODULE_OPERATION, regla 2): registrar (el auxiliar nombra al veterinario responsable), editar
// mientras está abierta, cerrar (firma) y corregir con motivo. La próxima fecha la sugiere el servidor con
// los días de la clínica y la decide el veterinario. Siempre con el alcance de clínica (ctx.cliId).
// Inventario (decisión 5): con producto del inventario, al cerrar se descuenta la cantidad usada (bloqueo
// del PRODUCTO, REGISTRO_CLINICO → PRODUCTO) y anular o corregir el lote o la cantidad la devuelve.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { dateOnlyToDate, todayInTimezone, toDateOnly } from "../../../common/utils/date.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { createClinicalRecord, findLockedRecord, getClinicalRecord, transitionClinicalRecord } from "../clinicalRecords/clinicalRecords.service.js";
import {
  assertResponsibleVet,
  assertStateAllows,
  columnChanges,
  historyIdempotencyTarget,
  RECORD_STATES,
  RECORD_TYPES,
} from "../clinicalRecords/clinicalRecordsTerms.js";
import { DEWORMING_FIELDS, nextDateProblem, productProblem, quantityText, suggestedNextDate, weightText } from "./dewormingsTerms.js";
import { lotsWithStock, lotStocks } from "../../inventory/products/products.service.js";
import { PRODUCT_TYPES, UNIT_PLURALS } from "../../inventory/products/productsTerms.js";
import { registerDewormingExit, reverseDewormingExits } from "../../inventory/stockMovements/stockMovements.service.js";
import { fefoSort, isExpired, lotLabel, toDecimal } from "../../inventory/stockMovements/stockMovementsTerms.js";

const NOT_FOUND = "No se encontró la desparasitación.";

/** Columnas del subtipo desde lo que llega de la API (ya validado y saneado). */
export const dewormingColumns = (input) =>
  Object.fromEntries(
    DEWORMING_FIELDS.map(({ field, column, type }) => {
      const value = input[field];
      if (value === undefined || value === null || value === "") return [column, null];
      if (type === "date") return [column, dateOnlyToDate(value)];
      if (type === "text") return [column, String(value).trim() || null];
      if (type === "quantity") return [column, quantityText(value)];
      if (type === "weight") return [column, weightText(value)];
      return [column, value];
    })
  );

/** La fila guardada con sus decimales como texto canónico, para comparar con lo que llega. */
const comparable = (row) =>
  row && {
    ...row,
    dwm_quantity: row.dwm_quantity === null || row.dwm_quantity === undefined ? null : toDecimal(row.dwm_quantity).toFixed(2),
    dwm_weight_kg: row.dwm_weight_kg === null || row.dwm_weight_kg === undefined ? null : toDecimal(row.dwm_weight_kg).toFixed(3),
  };

const LOT_INCLUDE = Object.freeze({
  tbl_product_lots: { select: { plt_number: true, plt_expiry_date: true, plt_is_default: true, tbl_products: { select: { prd_name: true, prd_unit: true } } } },
});

const dewormingDto = (row) => {
  const saved = comparable(row);
  const lot = row?.tbl_product_lots;
  return {
    ...Object.fromEntries(DEWORMING_FIELDS.map(({ field, column, type }) => [field, type === "date" ? toDateOnly(saved?.[column] ?? null) : (saved?.[column] ?? null)])),
    productName: lot?.tbl_products?.prd_name ?? row?.dwm_product_other ?? null,
    unit: lot?.tbl_products?.prd_unit ?? null,
    lot: lot && !lot.plt_is_default ? lot.plt_number : null,
    lotExpiry: lot ? toDateOnly(lot.plt_expiry_date) : null,
  };
};

/** Día de atención en la hora de la clínica ("AAAA-MM-DD"). */
const attendedDayOf = async (client, attendedAt, ctx) => {
  const clinic = await client.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } });
  return todayInTimezone(clinic?.cli_timezone ?? "UTC", new Date(attendedAt));
};

/** Lote con su producto, solo de la clínica; null si no existe. */
const findLot = (db, pltId, ctx) =>
  db.tbl_product_lots.findFirst({
    where: { plt_id: pltId, tbl_products: { cli_id: ctx.cliId } },
    select: {
      plt_id: true,
      prd_id: true,
      plt_number: true,
      plt_expiry_date: true,
      plt_is_default: true,
      tbl_products: { select: { prd_id: true, prd_name: true, prd_type: true, prd_unit: true, sta_id: true } },
    },
  });

/**
 * Reglas del contenido contra la BD (ADR-0021, "Validaciones"): producto del inventario o escrito (DOM-32);
 * el del inventario, de un producto medicamento activo de la clínica (solo si cambió, para no bloquear la
 * edición de un producto que se inactivó después), con existencias y sin vencer el día de la atención;
 * próxima fecha posterior a la atención y antes de dos años.
 */
const assertContent = async (tx, columns, { attendedAt, before }, ctx) => {
  const problem = productProblem(columns);
  if (problem) throw httpError(400, problem);
  const attendedDay = await attendedDayOf(tx, attendedAt, ctx);
  if (columns.plt_id) await assertInventoryLot(tx, columns.plt_id, { attendedDay, changed: columns.plt_id !== before?.plt_id }, ctx);
  const dateIssue = nextDateProblem(toDateOnly(columns.dwm_next_date), attendedDay);
  if (dateIssue) throw httpError(400, dateIssue);
};

/** Lote del inventario: de un medicamento de la clínica y sin vencer; si cambió, activo y con existencias. */
const assertInventoryLot = async (tx, pltId, { attendedDay, changed }, ctx) => {
  const lot = await findLot(tx, pltId, ctx);
  const product = lot?.tbl_products;
  if (!lot || product.prd_type !== PRODUCT_TYPES.MEDICATION) throw httpError(400, "El lote no es de un medicamento del inventario.");
  if (isExpired(lot, attendedDay)) throw httpError(400, "El lote estaba vencido el día de la desparasitación.");
  if (!changed) return;
  if (product.sta_id !== ACTIVE_STATUS) throw httpError(400, "El producto de ese lote está inactivo.");
  const stock = (await lotStocks(tx, { cli_id: ctx.cliId, plt_id: lot.plt_id })).get(lot.plt_id) ?? toDecimal(0);
  if (!stock.greaterThan(0)) throw httpError(409, lot.plt_is_default ? `${product.prd_name} no tiene existencias.` : `El lote ${lot.plt_number} no tiene existencias.`);
};

/** Producto del lote (para bloquearlo antes de la transacción), o null. */
const productOfLot = async (pltId, ctx) => (pltId ? ((await findLot(prisma, pltId, ctx))?.prd_id ?? null) : null);

/** Registro base ya bloqueado, de tipo desparasitación, con su subtipo. */
const loadLockedDeworming = async (tx, clrId, ctx) => {
  const record = await findLockedRecord(tx, clrId, ctx);
  if (record.clr_type !== RECORD_TYPES.DEWORMING) throw notFound(NOT_FOUND);
  const deworming = await tx.tbl_dewormings.findUnique({ where: { clr_id: clrId } });
  return { record, deworming };
};

const audit = (tx, clrId, ctx, changes) =>
  changes.length ? writeAudit(tx, { entity: AUDIT_ENTITIES.CLINICAL_RECORD, recordId: clrId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes }) : null;

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinical_records",
  keyField: "clr_idempotency_key",
  hashField: "clr_idempotency_hash",
  ownerField: "clr_create_by",
  replay: (row) => ({ message: "Desparasitación registrada.", clrId: row.clr_id }),
});

/**
 * Crea el registro base y la desparasitación dentro de un `tx` que ya bloqueó la MASCOTA. Lo usan
 * registrar una desparasitación y atender una cita (ADR-0013), dueña de su transacción. Devuelve el clrId.
 */
export const insertDeworming = async (tx, { petId, vetId, attendedAt, columns }, ctx, idempotencyData = {}) => {
  const clrId = await createClinicalRecord(tx, { petId, type: RECORD_TYPES.DEWORMING, attendedAt, vetId }, ctx, idempotencyData);
  await assertContent(tx, columns, { attendedAt }, ctx);
  await tx.tbl_dewormings.create({ data: { clr_id: clrId, clr_type: RECORD_TYPES.DEWORMING, ...columns } });
  await audit(tx, clrId, ctx, columnChanges(DEWORMING_FIELDS, null, columns));
  return clrId;
};

const createDeworming = ({ petId, vetId, attendedAt, columns, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, vetId, attendedAt, columns },
    // ADR-0009, decisión 6: crear bloquea la mascota para validar el fallecimiento bajo bloqueo.
    execute: (idempotencyData) =>
      withLockedTransaction({ MASCOTA: petId }, async (tx) => {
        const attendedNow = attendedAt || new Date().toISOString();
        const clrId = await insertDeworming(tx, { petId, vetId, attendedAt: attendedNow, columns }, ctx, idempotencyData);
        return { message: "Desparasitación registrada.", clrId };
      }),
  });

const updateOpenDeworming = ({ clrId, columns, ctx }) =>
  withLockedTransaction(
    { REGISTRO_CLINICO: clrId },
    async (tx) => {
      const { record, deworming } = await loadLockedDeworming(tx, clrId, ctx);
      assertStateAllows("edit", record.clr_state);
      assertResponsibleVet(record, ctx, "editar", "la desparasitación");
      await assertContent(tx, columns, { attendedAt: record.clr_attended_at, before: deworming }, ctx);
      const changes = columnChanges(DEWORMING_FIELDS, comparable(deworming), columns);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_dewormings.update({ where: { clr_id: clrId }, data: columns });
      await tx.tbl_clinical_records.update({ where: { clr_id: clrId }, data: { clr_update_by: ctx.useId } });
      await audit(tx, clrId, ctx, changes);
      return { message: "Desparasitación guardada." };
    },
    { idempotent: true }
  );

/**
 * Registra (clrId ausente) o edita una desparasitación abierta. Al registrar, el responsable es `vetId`
 * o quien registra (el auxiliar nombra al veterinario), y la atención es `attendedAt` o ahora.
 */
export const saveDeworming = async ({ clrId, petId, vetId, attendedAt, ctx, idempotencyKey, ...input }) => {
  const columns = dewormingColumns(input);
  if (clrId) return updateOpenDeworming({ clrId, columns, ctx });
  return createDeworming({ petId, vetId: vetId || ctx.useId, attendedAt: attendedAt || null, columns, ctx, idempotencyKey });
};

/**
 * Cierra (firma) la desparasitación: el veterinario responsable con tarjeta profesional (DOM-09). Con lote
 * del inventario, descuenta la cantidad usada bajo el bloqueo del PRODUCTO (decisión 5). El lote se lee antes
 * para saber qué producto bloquear; tomado el bloqueo se verifica que no haya cambiado.
 */
export const closeDeworming = async ({ clrId, ctx, idempotencyKey }) => {
  const current = await prisma.tbl_dewormings.findUnique({ where: { clr_id: clrId }, select: { plt_id: true } });
  const pltId = current?.plt_id ?? null;
  const prdId = await productOfLot(pltId, ctx);
  return runIdempotent({
    target: historyIdempotencyTarget("Desparasitación cerrada."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "close" },
    execute: (historyIdempotency) =>
      withLockedTransaction(prdId ? { REGISTRO_CLINICO: clrId, PRODUCTO: prdId } : { REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, deworming } = await loadLockedDeworming(tx, clrId, ctx);
        if ((deworming.plt_id ?? null) !== pltId) throw httpError(409, "La desparasitación cambió mientras la cerrabas. Vuelve a intentarlo.");
        await transitionClinicalRecord(tx, record, "close", ctx, { historyIdempotency });
        if (pltId) await registerDewormingExit(tx, { prdId, pltId, clrId, quantity: toDecimal(deworming.dwm_quantity).toFixed(2) }, ctx);
        return { message: "Desparasitación cerrada." };
      }),
  });
};

/**
 * Corrige una desparasitación cerrada (DOM-02): el responsable, con motivo, y algo tiene que cambiar. Si
 * cambia el lote o la cantidad, devuelve lo descontado y descuenta lo nuevo bajo el bloqueo de su producto.
 */
export const correctDeworming = async ({ clrId, correctionReason, ctx, idempotencyKey, ...input }) => {
  const columns = dewormingColumns(input);
  const payload = { clrId, action: "correct", correctionReason, columns: { ...columns } };
  const prdId = await productOfLot(columns.plt_id, ctx);
  return runIdempotent({
    target: historyIdempotencyTarget("Desparasitación corregida."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload,
    execute: (historyIdempotency) =>
      withLockedTransaction(prdId ? { REGISTRO_CLINICO: clrId, PRODUCTO: prdId } : { REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, deworming } = await loadLockedDeworming(tx, clrId, ctx);
        const before = comparable(deworming);
        if (record.clr_state === RECORD_STATES.CLOSED) {
          assertResponsibleVet(record, ctx, "corregir", "la desparasitación");
          await assertContent(tx, columns, { attendedAt: record.clr_attended_at, before }, ctx);
        }
        const changes = columnChanges(DEWORMING_FIELDS, before, columns);
        if (record.clr_state === RECORD_STATES.CLOSED && changes.length === 0) throw httpError(400, "No hay cambios para corregir.");
        // La transición verifica el estado (solo CLOSED) y el motivo; después se escribe el subtipo.
        await transitionClinicalRecord(tx, record, "correct", ctx, { reason: correctionReason, changes, historyIdempotency });
        await tx.tbl_dewormings.update({ where: { clr_id: clrId }, data: columns });
        const stockChanged = (before.plt_id ?? null) !== (columns.plt_id ?? null) || (before.dwm_quantity ?? null) !== (columns.dwm_quantity ?? null);
        if (stockChanged) {
          await reverseDewormingExits(tx, { clrId, reason: String(correctionReason).trim() }, ctx);
          if (columns.plt_id) await registerDewormingExit(tx, { prdId, pltId: columns.plt_id, clrId, quantity: columns.dwm_quantity }, ctx);
        }
        return { message: "Desparasitación corregida." };
      }),
  });
};

/** Detalle: la base (estado, historial, cambios, acciones) más el contenido de la desparasitación. */
export const getDeworming = async (clrId, ctx) => {
  const base = await getClinicalRecord(clrId, ctx);
  if (base.type !== RECORD_TYPES.DEWORMING) throw notFound(NOT_FOUND);
  const deworming = await prisma.tbl_dewormings.findUnique({ where: { clr_id: clrId }, include: LOT_INCLUDE });
  return { ...base, deworming: dewormingDto(deworming) };
};

/** Días de la clínica para la próxima fecha (ADR-0021, decisión 3). */
const clinicDays = async (client, ctx) => {
  const clinic = await client.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_deworm_internal_days: true, cli_deworm_external_days: true } });
  return { internal: clinic?.cli_deworm_internal_days ?? 90, external: clinic?.cli_deworm_external_days ?? 30 };
};

/** Próxima fecha sugerida para un tipo y un momento de atención (por defecto, ahora). */
export const previewNextDate = async ({ type, attendedAt }, ctx) => {
  const [days, attendedDay] = await Promise.all([clinicDays(prisma, ctx), attendedDayOf(prisma, attendedAt || new Date().toISOString(), ctx)]);
  return { days, nextDate: suggestedNextDate(attendedDay, type, days) };
};

/**
 * Lotes del inventario para desparasitar (decisión 2): de los medicamentos activos de la clínica, con
 * existencias y sin vencer el día de la atención (por defecto, hoy), el que vence primero arriba.
 */
export const getDewormingLots = async ({ attendedAt }, ctx) => {
  const day = await attendedDayOf(prisma, attendedAt || new Date().toISOString(), ctx);
  const products = await prisma.tbl_products.findMany({
    where: { cli_id: ctx.cliId, prd_type: PRODUCT_TYPES.MEDICATION, sta_id: ACTIVE_STATUS },
    select: { prd_id: true, prd_name: true, prd_presentation: true, prd_unit: true },
    take: 500,
  });
  const lots = (await lotsWithStock(prisma, products.map((p) => p.prd_id), ctx)).filter((lot) => toDecimal(lot.stock).greaterThan(0) && !isExpired(lot, day));
  return fefoSort(lots).map((lot) => {
    const product = products.find((p) => p.prd_id === lot.prd_id);
    const stock = toDecimal(lot.stock).toFixed(2);
    const unit = UNIT_PLURALS[product.prd_unit] ?? "unidades";
    const expiry = toDateOnly(lot.plt_expiry_date);
    return {
      value: lot.plt_id,
      label: [product.prd_name, product.prd_presentation, lot.plt_is_default ? "sin lote" : `lote ${lotLabel(lot)}`, expiry ? `vence ${expiry}` : null, `${stock} ${unit}`]
        .filter(Boolean)
        .join(" · "),
      productName: product.prd_name,
      unit: product.prd_unit,
      lot: lot.plt_is_default ? null : lot.plt_number,
      lotExpiry: expiry,
      stock,
    };
  });
};

/**
 * Desparasitaciones cerradas de la mascota (ADR-0021, decisión 9), de la más reciente a la más vieja, con
 * la próxima fecha. El cliente muestra la última de cada tipo.
 */
export const getPetDewormings = async (petId, ctx) => {
  const rows = await prisma.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, pet_id: petId, clr_type: RECORD_TYPES.DEWORMING, clr_state: RECORD_STATES.CLOSED },
    select: { clr_id: true, clr_attended_at: true, vet_user: USER_NAME_SELECT, tbl_dewormings: { include: LOT_INCLUDE } },
    orderBy: [{ clr_attended_at: "desc" }, { clr_id: "desc" }],
    take: 200,
  });
  return rows.map((row) => {
    const deworming = dewormingDto(row.tbl_dewormings);
    return {
      clrId: row.clr_id,
      attendedAt: row.clr_attended_at,
      vetName: userFullName(row.vet_user),
      type: deworming.type,
      productName: deworming.productName,
      dose: deworming.dose,
      lot: deworming.lot,
      nextDate: deworming.nextDate,
    };
  });
};
