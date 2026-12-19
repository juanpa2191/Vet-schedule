// Consulta (ADR-0010): subtipo CONSULTATION de la historia clínica. Usa las funciones de la base
// (ADR-0009) dentro de su propia transacción (CROSS_MODULE_OPERATION, regla 2): crear con el registro
// base, editar mientras está abierta, cerrar (firma) y corregir con motivo. Alcance de clínica en todo
// (cli_id de la sesión, ctx.cliId).
import { prisma } from "../../../common/configs/prismaClient.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { dateOnlyToDate, todayInTimezone, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { createClinicalRecord, findLockedRecord, getClinicalRecord, transitionClinicalRecord } from "../clinicalRecords/clinicalRecords.service.js";
import { assertResponsibleVet, assertStateAllows, historyIdempotencyTarget, RECORD_STATES, RECORD_TYPES } from "../clinicalRecords/clinicalRecordsTerms.js";
import { closeMissing, closeMissingMessage, CONSULTATION_FIELDS, consultationChanges, EXAM_SYSTEMS, measureText } from "./consultationsTerms.js";

const NOT_FOUND = "No se encontró la consulta.";

/** Columnas del subtipo desde lo que llega de la API (ya validado y saneado). */
const toColumns = (input) =>
  Object.fromEntries(
    CONSULTATION_FIELDS.map((definition) => {
      const value = input[definition.field];
      if (value === undefined || value === null || value === "") return [definition.column, null];
      if (definition.type === "date") return [definition.column, dateOnlyToDate(value)];
      if (definition.type === "text") return [definition.column, String(value).trim() || null];
      if (definition.type === "decimal") return [definition.column, measureText(value, definition.scale)];
      return [definition.column, value];
    })
  );

/** Filas del examen: los doce sistemas, con los que no vinieron como no evaluados. */
const toExams = (exams) => {
  const given = new Map((exams ?? []).map((exam) => [exam.system, exam]));
  return EXAM_SYSTEMS.map((system) => ({
    cex_system: system,
    cex_status: given.get(system)?.status ?? "NOT_EVALUATED",
    cex_notes: given.get(system)?.notes?.trim() || null,
  }));
};

const consultationDto = (row, exams) => ({
  ...Object.fromEntries(
    CONSULTATION_FIELDS.map((definition) => {
      const value = row?.[definition.column];
      if (definition.type === "decimal") return [definition.field, measureText(value, definition.scale)];
      if (definition.type === "date") return [definition.field, toDateOnly(value)];
      return [definition.field, value ?? null];
    })
  ),
  exams: EXAM_SYSTEMS.map((system) => {
    const exam = exams.find((item) => item.cex_system === system);
    return { system, status: exam?.cex_status ?? "NOT_EVALUATED", notes: exam?.cex_notes ?? null };
  }),
});

/** El próximo control es posterior al día de atención en la hora de la clínica (ADR-0010). */
const assertNextControl = async (tx, columns, attendedAt, ctx) => {
  if (!columns.con_next_control_date) return;
  const clinic = await tx.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } });
  const attendedDay = todayInTimezone(clinic?.cli_timezone ?? "UTC", new Date(attendedAt));
  if (toDateOnly(columns.con_next_control_date) <= attendedDay) throw httpError(400, "La fecha de próximo control debe ser posterior a la atención.");
};

const writeExams = async (tx, clrId, exams) => {
  await tx.tbl_consultation_exams.deleteMany({ where: { clr_id: clrId } });
  await tx.tbl_consultation_exams.createMany({ data: exams.map((exam) => ({ cex_id: newId(), clr_id: clrId, ...exam })) });
};

/** Registro base ya bloqueado, de tipo consulta, con su subtipo y su examen. */
const loadLockedConsultation = async (tx, clrId, ctx) => {
  const record = await findLockedRecord(tx, clrId, ctx);
  if (record.clr_type !== RECORD_TYPES.CONSULTATION) throw notFound(NOT_FOUND);
  const [consultation, exams] = await Promise.all([
    tx.tbl_consultations.findUnique({ where: { clr_id: clrId } }),
    tx.tbl_consultation_exams.findMany({ where: { clr_id: clrId } }),
  ]);
  return { record, consultation, exams };
};

const assertResponsible = (record, ctx, verb) => assertResponsibleVet(record, ctx, verb, "la consulta");

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinical_records",
  keyField: "clr_idempotency_key",
  hashField: "clr_idempotency_hash",
  ownerField: "clr_create_by",
  replay: (row) => ({ message: "Consulta creada.", clrId: row.clr_id }),
});

/**
 * Crea el registro base y la consulta dentro de un `tx` que ya bloqueó la MASCOTA (ADR-0009, decisión
 * 6). Lo usan crear una consulta y atender una cita (ADR-0013), que es dueña de su transacción
 * (CROSS_MODULE_OPERATION, regla 2). Devuelve el clrId.
 */
export const insertConsultation = async (tx, { petId, vetId, attendedAt, columns, exams }, ctx, idempotencyData = {}) => {
  const clrId = await createClinicalRecord(tx, { petId, type: RECORD_TYPES.CONSULTATION, attendedAt, vetId }, ctx, idempotencyData);
  await assertNextControl(tx, columns, attendedAt, ctx);
  await tx.tbl_consultations.create({ data: { clr_id: clrId, clr_type: RECORD_TYPES.CONSULTATION, ...columns } });
  await writeExams(tx, clrId, exams);
  const changes = consultationChanges(null, columns, [], exams);
  if (changes.length) await writeAudit(tx, { entity: AUDIT_ENTITIES.CLINICAL_RECORD, recordId: clrId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
  return clrId;
};

/** Contenido de una consulta recién abierta, sin datos: lo que crea atender una cita. */
export const emptyConsultationContent = () => ({ columns: toColumns({}), exams: toExams([]) });

const createConsultation = ({ petId, vetId, attendedAt, columns, exams, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, vetId, attendedAt, columns, exams },
    // ADR-0009, decisión 6: crear bloquea la mascota para validar el fallecimiento bajo bloqueo.
    execute: (idempotencyData) =>
      withLockedTransaction({ MASCOTA: petId }, async (tx) => {
        // "Ahora" se fija aquí y no en el contenido de la clave: el reintento sin fecha es la misma petición.
        const attendedNow = attendedAt || new Date().toISOString();
        const clrId = await insertConsultation(tx, { petId, vetId, attendedAt: attendedNow, columns, exams }, ctx, idempotencyData);
        return { message: "Consulta creada.", clrId };
      }),
  });

const updateOpenConsultation = ({ clrId, columns, exams, ctx }) =>
  withLockedTransaction(
    { REGISTRO_CLINICO: clrId },
    async (tx) => {
      const { record, consultation, exams: before } = await loadLockedConsultation(tx, clrId, ctx);
      assertStateAllows("edit", record.clr_state);
      assertResponsible(record, ctx, "editar");
      await assertNextControl(tx, columns, record.clr_attended_at, ctx);
      const changes = consultationChanges(consultation, columns, before, exams);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_consultations.update({ where: { clr_id: clrId }, data: columns });
      await writeExams(tx, clrId, exams);
      await tx.tbl_clinical_records.update({ where: { clr_id: clrId }, data: { clr_update_by: ctx.useId } });
      await writeAudit(tx, { entity: AUDIT_ENTITIES.CLINICAL_RECORD, recordId: clrId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
      return { message: "Consulta guardada." };
    },
    { idempotent: true }
  );

/**
 * Crea (clrId ausente) o edita una consulta abierta. Al crear, el responsable es `vetId` o quien
 * crea, y la atención es `attendedAt` o ahora. Tipo, mascota y fecha de atención no se editan.
 */
export const saveConsultation = async ({ clrId, petId, vetId, attendedAt, exams, ctx, idempotencyKey, ...input }) => {
  const columns = toColumns(input);
  const examRows = toExams(exams);
  if (clrId) return updateOpenConsultation({ clrId, columns, exams: examRows, ctx });
  return createConsultation({ petId, vetId: vetId || ctx.useId, attendedAt: attendedAt || null, columns, exams: examRows, ctx, idempotencyKey });
};

/**
 * Cierra la consulta dentro de un `tx` que ya bloqueó su REGISTRO_CLINICO: motivo, peso y un
 * diagnóstico; responsable con tarjeta (DOM-09). Lo usan cerrar y cerrar con cita (ADR-0010, decisión
 * 5). Devuelve el registro y la consulta tal como estaban.
 */
export const closeLockedConsultation = async (tx, clrId, ctx, historyIdempotency = {}) => {
  const { record, consultation } = await loadLockedConsultation(tx, clrId, ctx);
  if (record.clr_state === RECORD_STATES.OPEN) {
    const missing = closeMissing(consultation ?? {});
    if (missing.length) throw httpError(400, closeMissingMessage(missing));
  }
  await transitionClinicalRecord(tx, record, "close", ctx, { historyIdempotency });
  return { record, consultation };
};

/** Cierra (firma) la consulta, sin agendar el control. */
export const closeConsultation = ({ clrId, ctx, idempotencyKey }) =>
  runIdempotent({
    target: historyIdempotencyTarget("Consulta cerrada."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "close" },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        await closeLockedConsultation(tx, clrId, ctx, historyIdempotency);
        return { message: "Consulta cerrada." };
      }),
  });

/**
 * Corrige una consulta cerrada (DOM-02): el responsable, con motivo, y algo tiene que cambiar. Los
 * campos cambiados van en la misma operación que la fila CORRECT del historial. Sigue cumpliendo lo
 * que se exige para cerrar.
 */
export const correctConsultation = ({ clrId, correctionReason, exams, ctx, idempotencyKey, ...input }) => {
  const columns = toColumns(input);
  const examRows = toExams(exams);
  return runIdempotent({
    target: historyIdempotencyTarget("Consulta corregida."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "correct", correctionReason, columns, exams: examRows },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, consultation, exams: before } = await loadLockedConsultation(tx, clrId, ctx);
        if (record.clr_state === RECORD_STATES.CLOSED) assertResponsible(record, ctx, "corregir");
        await assertNextControl(tx, columns, record.clr_attended_at, ctx);
        const changes = consultationChanges(consultation, columns, before, examRows);
        if (record.clr_state === RECORD_STATES.CLOSED) {
          if (changes.length === 0) throw httpError(400, "No hay cambios para corregir.");
          const missing = closeMissing(columns);
          if (missing.length) throw httpError(400, closeMissingMessage(missing));
        }
        // La transición verifica el estado (solo CLOSED) y el motivo; después se escribe el subtipo.
        await transitionClinicalRecord(tx, record, "correct", ctx, { reason: correctionReason, changes, historyIdempotency });
        await tx.tbl_consultations.update({ where: { clr_id: clrId }, data: columns });
        await writeExams(tx, clrId, examRows);
        return { message: "Consulta corregida." };
      }),
  });
};

/** Detalle: la base (estado, historial, cambios, acciones) más el contenido de la consulta. */
export const getConsultation = async (clrId, ctx) => {
  const base = await getClinicalRecord(clrId, ctx);
  if (base.type !== RECORD_TYPES.CONSULTATION) throw notFound(NOT_FOUND);
  const [consultation, exams] = await Promise.all([
    prisma.tbl_consultations.findUnique({ where: { clr_id: clrId } }),
    prisma.tbl_consultation_exams.findMany({ where: { clr_id: clrId } }),
  ]);
  return { ...base, consultation: consultationDto(consultation, exams) };
};

/** Curva de peso (ADR-0010, decisión 7): consultas cerradas de la mascota con peso, de la más vieja a la más nueva. */
export const getPetWeightHistory = async (petId, ctx) => {
  const rows = await prisma.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, pet_id: petId, clr_type: RECORD_TYPES.CONSULTATION, clr_state: RECORD_STATES.CLOSED, tbl_consultations: { con_weight_kg: { not: null } } },
    select: { clr_id: true, clr_attended_at: true, tbl_consultations: { select: { con_weight_kg: true } } },
    orderBy: [{ clr_attended_at: "asc" }, { clr_id: "asc" }],
    take: 200,
  });
  return rows.map((row) => ({ clrId: row.clr_id, attendedAt: row.clr_attended_at, weightKg: measureText(row.tbl_consultations.con_weight_kg, 3) }));
};
