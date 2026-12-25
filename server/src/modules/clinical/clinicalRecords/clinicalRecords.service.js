// Base de la historia clínica (ADR-0009, nivel 3). Dos partes:
// 1. Funciones que reciben el `tx` para los subtipos (consulta, vacunación, fórmula): crear el
//    registro base y ejecutar sus transiciones con historial y bitácora (CROSS_MODULE_OPERATION, regla 2).
// 2. Endpoints propios: la historia de la mascota, el detalle con sus cambios, "mis registros
//    abiertos" y la anulación. Nada se borra (DOM-03): no hay eliminar ni cambiar estado.
// Alcance de clínica en todo: cli_id de la sesión (ctx.cliId); fuera de él, 404.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { reverseDewormingExits, reverseVaccinationExits } from "../../inventory/stockMovements/stockMovements.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { describeChanges } from "../../../common/services/auditDisplay.service.js";
import { paginate, filtersWhere, idFilter } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { todayInTimezone, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { allowedActions, assertTransition, closeBlocker, historyRow, isValidReason, RECORD_STATES, RECORD_TYPES, REASON_MAX, REASON_MIN } from "./clinicalRecordsTerms.js";

const NOT_FOUND = "No se encontró el registro clínico.";
// Tolerancia para la hora de atención "ahora" frente a relojes un poco adelantados.
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

const OPERATIONS = Object.freeze({ close: AUDIT_OPERATIONS.CLOSE, correct: AUDIT_OPERATIONS.CORRECT, void: AUDIT_OPERATIONS.VOID });

const RECORD_SELECT = Object.freeze({
  clr_id: true,
  cli_id: true,
  pet_id: true,
  clr_type: true,
  clr_state: true,
  clr_attended_at: true,
  use_id_vet: true,
  clr_closed_at: true,
  clr_voided_at: true,
  clr_void_reason: true,
  clr_update_at: true,
  vet_user: USER_NAME_SELECT,
  closed_by_user: USER_NAME_SELECT,
  voided_by_user: USER_NAME_SELECT,
  tbl_pets: { select: { pet_name: true, pet_record_number: true } },
  // Resumen de cada tipo para la línea de tiempo; cada subtipo nuevo agrega aquí lo suyo.
  tbl_consultations: { select: { con_reason: true, con_presumptive_diagnosis: true, con_final_diagnosis: true } },
  tbl_vaccinations: { select: { vac_vaccine_other: true, vac_next_dose_date: true, tbl_vaccines: { select: { vcn_name: true } } } },
  tbl_prescriptions: { select: { prs_number: true, prs_diagnosis: true } },
  tbl_dewormings: {
    select: { dwm_type: true, dwm_product_other: true, dwm_next_date: true, tbl_product_lots: { select: { tbl_products: { select: { prd_name: true } } } } },
  },
});

const DEWORMING_TYPE_NAMES = Object.freeze({ INTERNAL: "Interna", EXTERNAL: "Externa", BOTH: "Interna y externa" });

/**
 * Una línea que dice de qué fue el registro: motivo y diagnóstico de la consulta; vacuna y próxima
 * dosis de la vacunación; número y diagnóstico de la fórmula; tipo, producto y próxima fecha de la
 * desparasitación.
 */
const summaryOf = (row) => {
  const line = (...parts) => parts.filter(Boolean).join(" · ") || null;
  const { tbl_consultations: consultation, tbl_vaccinations: vaccination, tbl_prescriptions: prescription, tbl_dewormings: deworming } = row;
  if (consultation) return line(consultation.con_reason, consultation.con_final_diagnosis || consultation.con_presumptive_diagnosis);
  if (vaccination) {
    const nextDose = toDateOnly(vaccination.vac_next_dose_date);
    return line(vaccination.tbl_vaccines?.vcn_name ?? vaccination.vac_vaccine_other, nextDose ? `próxima dosis ${nextDose}` : null);
  }
  if (prescription) return line(`Fórmula N.º ${prescription.prs_number}`, prescription.prs_diagnosis);
  if (deworming) {
    const next = toDateOnly(deworming.dwm_next_date);
    const product = deworming.tbl_product_lots?.tbl_products?.prd_name ?? deworming.dwm_product_other;
    return line(DEWORMING_TYPE_NAMES[deworming.dwm_type], product, next ? `próxima ${next}` : null);
  }
  return null;
};

const toDto = (row) => ({
  clrId: row.clr_id,
  petId: row.pet_id,
  petName: row.tbl_pets?.pet_name ?? null,
  petRecordNumber: row.tbl_pets?.pet_record_number ?? null,
  type: row.clr_type,
  summary: summaryOf(row),
  state: row.clr_state,
  attendedAt: row.clr_attended_at,
  vetId: row.use_id_vet,
  vetName: userFullName(row.vet_user),
  closedAt: row.clr_closed_at,
  closedByName: userFullName(row.closed_by_user),
  voidedAt: row.clr_voided_at,
  voidedByName: userFullName(row.voided_by_user),
  voidReason: row.clr_void_reason,
  updatedAt: row.clr_update_at,
});

const inScope = (row, ctx) => Boolean(row) && row.cli_id === ctx.cliId;

// ---------------------------------------------------------------------------------------------
// 1. Para los subtipos: siempre dentro de su withLockedTransaction.
// ---------------------------------------------------------------------------------------------

/**
 * Crea el registro base en OPEN, con su historial y bitácora. Quien llama bloqueó la MASCOTA
 * (ADR-0009, decisión 6) y valida lo propio del subtipo. Guardas: mascota de la clínica y activa;
 * atención no futura, no antes del nacimiento ni después del fallecimiento (DOM-10); veterinario
 * responsable activo en la clínica.
 */
export const createClinicalRecord = async (tx, { petId, type, attendedAt, vetId }, ctx, idempotencyData = {}) => {
  const pet = await tx.tbl_pets.findUnique({
    where: { pet_id: petId },
    select: { cli_id: true, sta_id: true, pet_birth_date: true, pet_deceased_at: true },
  });
  if (!pet || pet.cli_id !== ctx.cliId || pet.sta_id === DELETED_STATUS) throw httpError(400, "La mascota no existe.");
  if (pet.sta_id !== ACTIVE_STATUS) throw httpError(400, "La mascota está inactiva.");

  const attended = new Date(attendedAt);
  if (Number.isNaN(attended.getTime())) throw httpError(400, "La fecha de atención no es válida.");
  if (attended.getTime() > Date.now() + FUTURE_TOLERANCE_MS) throw httpError(400, "La fecha de atención no puede ser futura.");
  const clinic = await tx.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } });
  const attendedDay = todayInTimezone(clinic?.cli_timezone ?? "UTC", attended);
  const birthDate = toDateOnly(pet.pet_birth_date);
  if (birthDate && attendedDay < birthDate) throw httpError(400, "La fecha de atención no puede ser anterior al nacimiento de la mascota.");
  const deceasedAt = toDateOnly(pet.pet_deceased_at);
  if (deceasedAt && attendedDay > deceasedAt) throw httpError(400, "La mascota falleció antes de esa fecha: no admite registros posteriores.");

  const vet = await tx.tbl_users.findUnique({ where: { use_id: vetId }, select: { cli_id: true, sta_id: true } });
  if (!vet || vet.cli_id !== ctx.cliId || vet.sta_id !== ACTIVE_STATUS) throw httpError(400, "El veterinario responsable no existe o está inactivo.");

  const clrId = newId();
  await tx.tbl_clinical_records.create({
    data: {
      clr_id: clrId,
      cli_id: ctx.cliId,
      pet_id: petId,
      clr_type: type,
      clr_state: assertTransition("create", null).to,
      clr_attended_at: attended,
      use_id_vet: vetId,
      sta_id: ACTIVE_STATUS,
      ...idempotencyData,
      clr_create_by: ctx.useId,
      clr_update_by: ctx.useId,
    },
  });
  await tx.tbl_clinical_record_history.create({ data: { crh_id: newId(), clr_id: clrId, ...historyRow("create", null, ctx) } });
  await writeAudit(tx, {
    entity: AUDIT_ENTITIES.CLINICAL_RECORD,
    recordId: clrId,
    operation: AUDIT_OPERATIONS.CREATE,
    ctx,
    changes: [
      { field: "clr_type", oldValue: null, newValue: type },
      { field: "pet_id", oldValue: null, newValue: petId },
      { field: "use_id_vet", oldValue: null, newValue: vetId },
      { field: "clr_attended_at", oldValue: null, newValue: attended },
    ],
  });
  return clrId;
};

/** Lee el registro ya bloqueado; fuera de la clínica, 404. */
export const findLockedRecord = async (tx, clrId, ctx) => {
  const record = await tx.tbl_clinical_records.findUnique({ where: { clr_id: clrId } });
  if (!inScope(record, ctx)) throw notFound(NOT_FOUND);
  return record;
};

/** Usuario que firma: su tarjeta profesional, para DOM-09. */
export const loadSigner = async (tx, ctx) => {
  const user = await tx.tbl_users.findUnique({ where: { use_id: ctx.useId }, select: { use_professional_card: true } });
  return { useId: ctx.useId, professionalCard: user?.use_professional_card ?? null };
};

/**
 * Ejecuta close, correct o void sobre un registro ya bloqueado: verifica la transición y sus guardas,
 * actualiza el estado, escribe el historial y la bitácora con el mismo id de operación. `changes` son
 * los campos del subtipo que cambiaron en esta misma operación (corrección). Devuelve el estado nuevo.
 */
export const transitionClinicalRecord = async (tx, record, name, ctx, { reason = null, changes = [], historyIdempotency = {} } = {}) => {
  const rule = assertTransition(name, record.clr_state);
  if (rule.requiresReason && !isValidReason(reason)) throw httpError(400, `El motivo debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`);
  if (name === "close") {
    const blocker = closeBlocker(record, await loadSigner(tx, ctx));
    if (blocker) throw httpError(403, blocker);
  }
  const now = new Date();
  const update = {
    clr_state: rule.to,
    clr_update_by: ctx.useId,
    ...(name === "close" ? { clr_closed_at: now, clr_closed_by: ctx.useId } : {}),
    ...(name === "void" ? { clr_voided_at: now, clr_voided_by: ctx.useId, clr_void_reason: String(reason).trim() } : {}),
  };
  await tx.tbl_clinical_records.update({ where: { clr_id: record.clr_id }, data: update });
  await tx.tbl_clinical_record_history.create({
    data: { crh_id: newId(), clr_id: record.clr_id, ...historyRow(name, record.clr_state, ctx, reason), ...historyIdempotency },
  });
  await writeAudit(tx, {
    entity: AUDIT_ENTITIES.CLINICAL_RECORD,
    recordId: record.clr_id,
    operation: OPERATIONS[name],
    ctx,
    changes: [
      { field: "clr_state", oldValue: record.clr_state, newValue: rule.to },
      ...(rule.requiresReason ? [{ field: "motivo", oldValue: null, newValue: String(reason).trim() }] : []),
      ...changes,
    ],
  });
  return rule.to;
};

// ---------------------------------------------------------------------------------------------
// 2. Endpoints de la base.
// ---------------------------------------------------------------------------------------------

/** Historia de una mascota (línea de tiempo, lo más reciente primero), o la lista filtrada. */
export const paginationClinicalRecords = async ({ petId, state, type, mine, first, rows, page, limit }, ctx) => {
  const where = filtersWhere({ cli_id: ctx.cliId }, [
    idFilter("pet_id", petId),
    state ? { clr_state: state } : null,
    type ? { clr_type: type } : null,
    mine ? { use_id_vet: ctx.useId } : null,
  ]);
  const result = await paginate(
    prisma.tbl_clinical_records,
    { where, select: RECORD_SELECT, orderBy: [{ clr_attended_at: "desc" }, { clr_id: "desc" }] },
    { first, rows, page, limit }
  );
  return { ...result, results: result.results.map(toDto) };
};

/** "Mis registros abiertos" para el inicio (ADR-0009, decisión 7): los del veterinario en elaboración. */
/**
 * Veterinarios que pueden ser responsables de un registro (ADR-0011, decisión 5: el auxiliar nombra al
 * veterinario): usuarios activos de la clínica con tarjeta profesional, por nombre.
 */
export const getVetsSelect = async (ctx) => {
  const rows = await prisma.tbl_users.findMany({
    where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS, use_professional_card: { not: null } },
    select: { use_id: true, use_name: true, use_lastname: true },
    orderBy: [{ use_name: "asc" }, { use_lastname: "asc" }],
    take: 200,
  });
  return rows.map((row) => ({ value: row.use_id, label: userFullName(row) }));
};

export const getMyOpenClinicalRecords = async (ctx) => {
  const rows = await prisma.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, use_id_vet: ctx.useId, clr_state: RECORD_STATES.OPEN },
    select: RECORD_SELECT,
    orderBy: [{ clr_attended_at: "asc" }, { clr_id: "asc" }],
    take: 50,
  });
  return rows.map(toDto);
};

/** Detalle: el registro, su historial y lo que cambió en cada operación (bitácora), y las acciones posibles. */
export const getClinicalRecord = async (clrId, ctx) => {
  const row = await prisma.tbl_clinical_records.findFirst({ where: { clr_id: clrId, cli_id: ctx.cliId }, select: RECORD_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  const [history, changes, viewer] = await Promise.all([
    prisma.tbl_clinical_record_history.findMany({
      where: { clr_id: clrId },
      select: { crh_id: true, crh_action: true, crh_state_from: true, crh_state_to: true, crh_reason: true, crh_operation_id: true, crh_create_at: true, created_by_user: USER_NAME_SELECT },
      orderBy: [{ crh_create_at: "asc" }, { crh_id: "asc" }],
    }),
    prisma.tbl_audit_log.findMany({
      where: { aud_entity: AUDIT_ENTITIES.CLINICAL_RECORD, aud_record_id: clrId },
      select: { aud_operation_id: true, aud_field: true, aud_old_value: true, aud_new_value: true, aud_create_at: true, use_id: true },
      orderBy: [{ aud_create_at: "asc" }, { aud_id: "asc" }],
    }),
    loadSigner(prisma, ctx),
  ]);
  // Los valores se leen con nombres y tipo de fecha (describeChanges); la bitácora guarda ids y fechas técnicas.
  const described = await describeChanges(
    changes.map((change) => ({ field: change.aud_field, oldValue: change.aud_old_value, newValue: change.aud_new_value })),
    ctx
  );
  const byOperation = new Map();
  changes.forEach((change, index) => {
    if (!byOperation.has(change.aud_operation_id)) byOperation.set(change.aud_operation_id, { at: change.aud_create_at, useId: change.use_id, changes: [] });
    byOperation.get(change.aud_operation_id).changes.push(described[index]);
  });
  const transitions = history.map((entry) => ({
    crhId: entry.crh_id,
    action: entry.crh_action,
    stateFrom: entry.crh_state_from,
    stateTo: entry.crh_state_to,
    reason: entry.crh_reason,
    createdAt: entry.crh_create_at,
    createdByName: userFullName(entry.created_by_user),
    changes: byOperation.get(entry.crh_operation_id)?.changes ?? [],
  }));
  // Lo editado mientras estaba abierto no es una transición: no tiene fila en el historial, pero la
  // bitácora lo guarda y la vista de cambios lo muestra como "EDIT".
  const linked = new Set(history.map((entry) => entry.crh_operation_id));
  const editOperations = [...byOperation.entries()].filter(([operationId]) => !linked.has(operationId));
  const editors = editOperations.length
    ? await prisma.tbl_users.findMany({ where: { use_id: { in: [...new Set(editOperations.map(([, op]) => op.useId).filter(Boolean))] } }, select: { use_id: true, ...USER_NAME_SELECT.select } })
    : [];
  const edits = editOperations.map(([operationId, op]) => ({
    crhId: operationId,
    action: "EDIT",
    stateFrom: null,
    stateTo: null,
    reason: null,
    createdAt: op.at,
    createdByName: userFullName(editors.find((user) => user.use_id === op.useId)),
    changes: op.changes,
  }));
  return {
    ...toDto(row),
    allowedActions: allowedActions(row, viewer),
    history: [...transitions, ...edits].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
  };
};

const VOID_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinical_record_history",
  keyField: "crh_idempotency_key",
  hashField: "crh_idempotency_hash",
  ownerField: "crh_create_by",
  replay: () => ({ message: "Registro anulado." }),
});

/**
 * Anula un registro abierto o cerrado, con motivo (ADR-0009, decisión 2). VOIDED es terminal. Una
 * vacunación cerrada con lote del inventario devuelve la dosis (ADR-0016, decisión 8) y una
 * desparasitación cerrada, la cantidad usada (ADR-0021, decisión 5): el reverso solo suma, así que no
 * necesita el bloqueo del producto.
 */
export const voidClinicalRecord = ({ clrId, reason, ctx, idempotencyKey }) =>
  runIdempotent({
    target: VOID_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "void", reason },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        const record = await findLockedRecord(tx, clrId, ctx);
        await transitionClinicalRecord(tx, record, "void", ctx, { reason, historyIdempotency });
        if (record.clr_type === RECORD_TYPES.VACCINATION) await reverseVaccinationExits(tx, { clrId, reason: String(reason).trim() }, ctx);
        if (record.clr_type === RECORD_TYPES.DEWORMING) await reverseDewormingExits(tx, { clrId, reason: String(reason).trim() }, ctx);
        return { message: "Registro anulado." };
      }),
  });
