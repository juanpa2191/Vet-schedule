// Agenda (ADR-0013, nivel 3 con operaciones de nivel 4). La cita es una raíz con alcance de clínica
// (cli_id de la sesión, ctx.cliId) y su máquina de estados en appointmentsTerms.js. Sin cruces por
// veterinario (DOM-06): agendar y reprogramar bloquean al veterinario (USUARIO) antes de validar.
// Dos operaciones entre módulos tienen aquí su dueño (CROSS_MODULE_OPERATION, regla 2):
//   - atender una cita crea la consulta o la vacunación ligada, en la misma transacción;
//   - cerrar una consulta con próximo control agenda la cita del control (ADR-0010, decisión 5).
// Toda cita nueva o reprogramada cabe en el horario de la clínica y del veterinario (ADR-0019, DOM-29),
// salvo la marcada "fuera de horario" (urgencia), con el permiso que verifica la ruta.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { todayInTimezone, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { closeLockedConsultation, emptyConsultationContent, insertConsultation } from "../consultations/consultations.service.js";
import { insertVaccination, vaccinationColumns } from "../vaccinations/vaccinations.service.js";
import { dewormingColumns, insertDeworming } from "../dewormings/dewormings.service.js";
import { historyIdempotencyTarget } from "../clinicalRecords/clinicalRecordsTerms.js";
import { assertWithinSchedule } from "../schedules/schedules.service.js";
import { cancelAppointmentReminders } from "../reminders/reminders.service.js";
import {
  ACTIVE_STATES,
  allowedActions,
  assertTransition,
  clinicTime,
  defaultEnd,
  historyRow,
  isValidCancelReason,
  PAST_TOLERANCE_MS,
  rangeProblem,
} from "./appointmentsTerms.js";

const NOT_FOUND = "No se encontró la cita.";
const MAX_RANGE_DAYS = 62;
const DAY_MS = 24 * 60 * 60 * 1000;

const OPERATIONS = Object.freeze({
  schedule: AUDIT_OPERATIONS.CREATE,
  edit: AUDIT_OPERATIONS.UPDATE,
  reschedule: AUDIT_OPERATIONS.RESCHEDULE,
  confirm: AUDIT_OPERATIONS.CONFIRM,
  attend: AUDIT_OPERATIONS.ATTEND,
  noShow: AUDIT_OPERATIONS.NO_SHOW,
  cancel: AUDIT_OPERATIONS.CANCEL,
});

const APPOINTMENT_SELECT = Object.freeze({
  apt_id: true,
  cli_id: true,
  pet_id: true,
  use_id_vet: true,
  apt_type: true,
  apt_state: true,
  apt_start: true,
  apt_end: true,
  apt_reason: true,
  apt_comments: true,
  apt_cancel_reason: true,
  apt_outside_hours: true,
  clr_id_origin: true,
  clr_id_attention: true,
  apt_update_at: true,
  vet_user: USER_NAME_SELECT,
  tbl_pets: { select: { pet_name: true, pet_record_number: true, tbl_owners: { select: { own_name: true, own_mobile: true } } } },
});

const toDto = (row, now = new Date()) => ({
  aptId: row.apt_id,
  petId: row.pet_id,
  petName: row.tbl_pets?.pet_name ?? null,
  petRecordNumber: row.tbl_pets?.pet_record_number ?? null,
  ownerName: row.tbl_pets?.tbl_owners?.own_name ?? null,
  ownerMobile: row.tbl_pets?.tbl_owners?.own_mobile ?? null,
  vetId: row.use_id_vet,
  vetName: userFullName(row.vet_user),
  type: row.apt_type,
  state: row.apt_state,
  start: row.apt_start,
  end: row.apt_end,
  reason: row.apt_reason,
  comments: row.apt_comments,
  cancelReason: row.apt_cancel_reason,
  outsideHours: Boolean(row.apt_outside_hours),
  originClrId: row.clr_id_origin,
  attentionClrId: row.clr_id_attention,
  updatedAt: row.apt_update_at,
  allowedActions: allowedActions(row, now),
});

const clinicTimezone = async (client, ctx) =>
  (await client.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } }))?.cli_timezone ?? "UTC";

/** Lectura sin bloqueo de una cita de la clínica, para saber qué bloquear (mascota y veterinario no cambian de dueño). */
const peekAppointment = async (aptId, ctx) => {
  const row = await prisma.tbl_appointments.findFirst({ where: { apt_id: aptId, cli_id: ctx.cliId }, select: { pet_id: true, use_id_vet: true } });
  if (!row) throw notFound(NOT_FOUND);
  return row;
};

/** Lee la cita ya bloqueada; fuera de la clínica, 404. */
const findLockedAppointment = async (tx, aptId, ctx) => {
  const row = await tx.tbl_appointments.findUnique({ where: { apt_id: aptId } });
  if (!row || row.cli_id !== ctx.cliId) throw notFound(NOT_FOUND);
  return row;
};

/** Mascota de la clínica, activa y viva (DOM-10). Quien llama bloqueó la MASCOTA. */
const assertPetCanBook = async (tx, petId, ctx) => {
  const pet = await tx.tbl_pets.findUnique({ where: { pet_id: petId }, select: { cli_id: true, sta_id: true, pet_deceased_at: true } });
  if (!pet || pet.cli_id !== ctx.cliId || pet.sta_id === DELETED_STATUS) throw httpError(400, "La mascota no existe.");
  if (pet.sta_id !== ACTIVE_STATUS) throw httpError(400, "La mascota está inactiva.");
  if (pet.pet_deceased_at) throw httpError(400, "La mascota falleció: no admite citas.");
};

/** Veterinario activo de la clínica con tarjeta profesional (ADR-0013, "Reglas de negocio"). */
const assertVet = async (tx, vetId, ctx) => {
  const vet = await tx.tbl_users.findUnique({ where: { use_id: vetId }, select: { cli_id: true, sta_id: true, use_professional_card: true } });
  if (!vet || vet.cli_id !== ctx.cliId || vet.sta_id !== ACTIVE_STATUS || !vet.use_professional_card) {
    throw httpError(400, "El veterinario no existe, está inactivo o no tiene tarjeta profesional.");
  }
};

/**
 * Horario válido y libre: rango del mismo día de la clínica, no en el pasado, y sin cruce con otra cita
 * activa del veterinario (DOM-06). Quien llama bloqueó al veterinario: la consulta de cruces ve lo
 * confirmado por los demás. `exceptId` es la propia cita al reprogramar.
 */
const assertSlot = async (tx, { vetId, start, end, exceptId = null }, ctx) => {
  const timezone = await clinicTimezone(tx, ctx);
  const problem = rangeProblem(start, end, timezone);
  if (problem) throw httpError(400, problem);
  if (start.getTime() < Date.now() - PAST_TOLERANCE_MS) throw httpError(400, "La cita no puede empezar en el pasado.");
  const clash = await tx.tbl_appointments.findFirst({
    where: {
      cli_id: ctx.cliId,
      use_id_vet: vetId,
      apt_state: { in: ACTIVE_STATES },
      apt_start: { lt: end },
      apt_end: { gt: start },
      ...(exceptId ? { apt_id: { not: exceptId } } : {}),
    },
    select: { apt_start: true, apt_end: true, tbl_pets: { select: { pet_name: true } } },
    orderBy: { apt_start: "asc" },
  });
  if (clash) {
    throw httpError(409, `El veterinario ya tiene una cita de ${clinicTime(clash.apt_start, timezone)} a ${clinicTime(clash.apt_end, timezone)} con ${clash.tbl_pets?.pet_name ?? "otra mascota"}.`);
  }
  return timezone;
};

/** Nota del historial de una cita agendada o reprogramada fuera de horario (ADR-0019, decisión 6). */
export const OUTSIDE_HOURS_NOTE = "Fuera de horario (urgencia)";

const writeHistory = (tx, aptId, name, fromState, ctx, { reason = null, historyIdempotency = {}, note = null } = {}) =>
  tx.tbl_appointment_history.create({
    data: { aph_id: newId(), apt_id: aptId, ...historyRow(name, fromState, ctx, reason), ...(note ? { aph_reason: note } : {}), ...historyIdempotency },
  });

const audit = (tx, aptId, name, ctx, changes) =>
  writeAudit(tx, { entity: AUDIT_ENTITIES.APPOINTMENT, recordId: aptId, operation: OPERATIONS[name], ctx, changes });

/** Valor comparable de una columna de la cita, para la bitácora. */
const text = (value) => {
  if (value === null || value === undefined || value === "") return null;
  return value instanceof Date ? value.toISOString() : String(value);
};

const CONTENT_COLUMNS = Object.freeze(["apt_type", "apt_reason", "apt_comments"]);
const SLOT_COLUMNS = Object.freeze(["use_id_vet", "apt_start", "apt_end"]);

const changesBetween = (before, after, columns) =>
  columns.flatMap((column) => {
    const oldValue = text(before?.[column]);
    const newValue = text(after[column]);
    return oldValue === newValue ? [] : [{ field: column, oldValue, newValue }];
  });

/**
 * Agenda una cita dentro de un `tx` que ya bloqueó la MASCOTA y al veterinario (USUARIO). La usan
 * agendar y cerrar una consulta con control. `origin` es la consulta que la generó. Devuelve el aptId.
 */
const insertAppointment = async (tx, { petId, vetId, type, start, end, reason, comments, origin = null, outsideHours = false }, ctx, idempotencyData = {}) => {
  await assertPetCanBook(tx, petId, ctx);
  await assertVet(tx, vetId, ctx);
  await assertSlot(tx, { vetId, start, end }, ctx);
  await assertWithinSchedule(tx, { vetId, start, end, outsideHours }, ctx);
  const aptId = newId();
  const row = {
    apt_id: aptId,
    cli_id: ctx.cliId,
    pet_id: petId,
    use_id_vet: vetId,
    apt_type: type,
    apt_state: assertTransition("schedule", null).to,
    apt_start: start,
    apt_end: end,
    apt_reason: reason,
    apt_comments: comments,
    apt_outside_hours: Boolean(outsideHours),
    clr_id_origin: origin,
    sta_id: ACTIVE_STATUS,
    ...idempotencyData,
    apt_create_by: ctx.useId,
    apt_update_by: ctx.useId,
  };
  await tx.tbl_appointments.create({ data: row });
  await writeHistory(tx, aptId, "schedule", null, ctx, { note: outsideHours ? OUTSIDE_HOURS_NOTE : null });
  await audit(tx, aptId, "schedule", ctx, [
    { field: "pet_id", oldValue: null, newValue: petId },
    ...changesBetween(null, row, [...SLOT_COLUMNS, ...CONTENT_COLUMNS, "clr_id_origin"]),
    ...(outsideHours ? [{ field: "apt_outside_hours", oldValue: null, newValue: "1" }] : []),
  ]);
  return aptId;
};

/** Inicio y fin desde la API: fin por defecto a los 30 minutos. */
const toSlot = ({ start, end }) => {
  const startDate = new Date(start);
  return { start: startDate, end: end ? new Date(end) : defaultEnd(startDate) };
};

const clean = (value) => (value === undefined || value === null || String(value).trim() === "" ? null : String(value).trim());

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_appointments",
  keyField: "apt_idempotency_key",
  hashField: "apt_idempotency_hash",
  ownerField: "apt_create_by",
  replay: (row) => ({ message: "Cita agendada.", aptId: row.apt_id }),
});

const createAppointment = ({ content, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: content,
    execute: (idempotencyData) =>
      withLockedTransaction({ MASCOTA: content.petId, USUARIO: content.vetId }, async (tx) => {
        const aptId = await insertAppointment(tx, { ...content, ...toSlot(content) }, ctx, idempotencyData);
        return { message: "Cita agendada.", aptId };
      }),
  });

/**
 * Validaciones de una reprogramación (mascota, veterinario, cruces y horario) y la marca "fuera de
 * horario", que se decide de nuevo: la hora nueva puede caber en el horario. Devuelve su cambio.
 */
const checkReschedule = async (tx, { before, after, petId, aptId, outsideHours }, ctx) => {
  const { use_id_vet: vetId, apt_start: start, apt_end: end } = after;
  await assertPetCanBook(tx, petId, ctx);
  if (vetId !== before.use_id_vet) await assertVet(tx, vetId, ctx);
  await assertSlot(tx, { vetId, start, end, exceptId: aptId }, ctx);
  await assertWithinSchedule(tx, { vetId, start, end, outsideHours }, ctx);
  after.apt_outside_hours = outsideHours;
  if (Boolean(before.apt_outside_hours) === outsideHours) return [];
  return [{ field: "apt_outside_hours", oldValue: before.apt_outside_hours ? "1" : "0", newValue: outsideHours ? "1" : "0" }];
};

/**
 * Edita una cita activa. Si cambia la hora o el veterinario, es una reprogramación: valida el horario
 * bajo el bloqueo del veterinario nuevo y la cita vuelve a SCHEDULED. Si solo cambia tipo, motivo o
 * comentarios, conserva su estado. La mascota no cambia.
 */
const updateAppointment = async ({ aptId, content, ctx }) => {
  const { pet_id: petId } = await peekAppointment(aptId, ctx);
  return withLockedTransaction(
    { MASCOTA: petId, CITA: aptId, USUARIO: content.vetId },
    async (tx) => {
      const before = await findLockedAppointment(tx, aptId, ctx);
      const { start, end } = toSlot(content);
      const after = { use_id_vet: content.vetId, apt_start: start, apt_end: end, apt_type: content.type, apt_reason: content.reason, apt_comments: content.comments };
      const slotChanges = changesBetween(before, after, SLOT_COLUMNS);
      const contentChanges = changesBetween(before, after, CONTENT_COLUMNS);
      if (slotChanges.length === 0 && contentChanges.length === 0) return { message: "No había cambios." };
      const name = slotChanges.length ? "reschedule" : "edit";
      const rule = assertTransition(name, before.apt_state);
      const outsideHours = Boolean(content.outsideHours);
      const markChange = name === "reschedule" ? await checkReschedule(tx, { before, after, petId, aptId, outsideHours }, ctx) : [];
      await tx.tbl_appointments.update({ where: { apt_id: aptId }, data: { ...after, apt_state: rule.to, apt_update_by: ctx.useId } });
      // ADR-0018, decisión 2: el aviso de la hora anterior no sale; la próxima revisión crea el de la nueva.
      if (name === "reschedule") await cancelAppointmentReminders(tx, aptId, "La cita se reprogramó.", ctx);
      await writeHistory(tx, aptId, name, before.apt_state, ctx, { note: name === "reschedule" && outsideHours ? OUTSIDE_HOURS_NOTE : null });
      const stateChange = rule.to === before.apt_state ? [] : [{ field: "apt_state", oldValue: before.apt_state, newValue: rule.to }];
      await audit(tx, aptId, name, ctx, [...stateChange, ...slotChanges, ...contentChanges, ...markChange]);
      return { message: name === "reschedule" ? "Cita reprogramada." : "Cita guardada." };
    },
    { idempotent: true }
  );
};

/** Agenda (aptId ausente) o edita / reprograma una cita activa. */
export const saveAppointment = async ({ aptId, petId, vetId, type, start, end, reason, comments, outsideHours = false, ctx, idempotencyKey }) => {
  const content = { petId, vetId, type, start, end: end || null, reason: clean(reason), comments: clean(comments), outsideHours: Boolean(outsideHours) };
  if (aptId) return updateAppointment({ aptId, content, ctx });
  return createAppointment({ content, ctx, idempotencyKey });
};

/** Idempotencia de una transición: la clave vive en la fila del historial que escribe. */
const historyTarget = (message) => ({
  model: "tbl_appointment_history",
  keyField: "aph_idempotency_key",
  hashField: "aph_idempotency_hash",
  ownerField: "aph_create_by",
  replay: () => ({ message }),
});

/** Por qué deja de salir el aviso pendiente de la cita (ADR-0018, decisión 2). */
const REMINDER_CANCEL_REASONS = Object.freeze({ cancel: "La cita se canceló.", noShow: "El propietario no asistió.", attend: "La cita ya se atendió." });

/** Confirmar, inasistencia y cancelar: solo cambian el estado, con historial y bitácora. */
const simpleTransition = (name, message) => ({ aptId, reason = null, ctx, idempotencyKey }) =>
  runIdempotent({
    target: historyTarget(message),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { aptId, action: name, reason },
    execute: (historyIdempotency) =>
      withLockedTransaction({ CITA: aptId }, async (tx) => {
        const before = await findLockedAppointment(tx, aptId, ctx);
        const rule = assertTransition(name, before.apt_state);
        if (rule.afterStart && Date.now() < new Date(before.apt_start).getTime()) {
          throw httpError(409, "La inasistencia se marca después de la hora de inicio de la cita.");
        }
        if (rule.requiresReason && !isValidCancelReason(reason)) throw httpError(400, "El motivo de la cancelación debe tener entre 5 y 300 caracteres.");
        const trimmed = rule.requiresReason ? String(reason).trim() : null;
        await tx.tbl_appointments.update({
          where: { apt_id: aptId },
          data: { apt_state: rule.to, apt_update_by: ctx.useId, ...(trimmed ? { apt_cancel_reason: trimmed } : {}) },
        });
        if (REMINDER_CANCEL_REASONS[name]) await cancelAppointmentReminders(tx, aptId, REMINDER_CANCEL_REASONS[name], ctx);
        await writeHistory(tx, aptId, name, before.apt_state, ctx, { reason: trimmed, historyIdempotency });
        await audit(tx, aptId, name, ctx, [
          { field: "apt_state", oldValue: before.apt_state, newValue: rule.to },
          ...(trimmed ? [{ field: "apt_cancel_reason", oldValue: null, newValue: trimmed }] : []),
        ]);
        return { message };
      }),
  });

export const confirmAppointment = simpleTransition("confirm", "Cita confirmada.");
export const markNoShowAppointment = simpleTransition("noShow", "Inasistencia registrada.");
export const cancelAppointment = simpleTransition("cancel", "Cita cancelada.");

/**
 * Atiende una cita (ADR-0013, nivel 4): en la misma transacción crea el registro clínico ligado
 * (la vacunación si llega `vaccination`, la desparasitación si llega `deworming`, si no una consulta
 * abierta), con el veterinario de la cita, y
 * la deja ATTENDED con el registro que resultó. Bloquea la MASCOTA y la CITA.
 */
export const attendAppointment = async ({ aptId, vaccination = null, deworming = null, ctx, idempotencyKey }) => {
  const { pet_id: petId } = await peekAppointment(aptId, ctx);
  return runIdempotent({
    target: historyTarget("Cita atendida."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { aptId, action: "attend", vaccination, ...(deworming ? { deworming } : {}) },
    execute: (historyIdempotency) =>
      withLockedTransaction({ MASCOTA: petId, CITA: aptId }, async (tx) => {
        const before = await findLockedAppointment(tx, aptId, ctx);
        const rule = assertTransition("attend", before.apt_state);
        const attendedAt = new Date().toISOString();
        const record = { petId, vetId: before.use_id_vet, attendedAt };
        let clrId;
        let recordType = "CONSULTATION";
        if (vaccination) {
          clrId = await insertVaccination(tx, { ...record, columns: vaccinationColumns(vaccination) }, ctx);
          recordType = "VACCINATION";
        } else if (deworming) {
          clrId = await insertDeworming(tx, { ...record, columns: dewormingColumns(deworming) }, ctx);
          recordType = "DEWORMING";
        } else {
          clrId = await insertConsultation(tx, { ...record, ...emptyConsultationContent() }, ctx);
        }
        await tx.tbl_appointments.update({ where: { apt_id: aptId }, data: { apt_state: rule.to, clr_id_attention: clrId, apt_update_by: ctx.useId } });
        await cancelAppointmentReminders(tx, aptId, REMINDER_CANCEL_REASONS.attend, ctx);
        await writeHistory(tx, aptId, "attend", before.apt_state, ctx, { historyIdempotency });
        await audit(tx, aptId, "attend", ctx, [
          { field: "apt_state", oldValue: before.apt_state, newValue: rule.to },
          { field: "clr_id_attention", oldValue: null, newValue: clrId },
        ]);
        return { message: "Cita atendida.", clrId, recordType };
      }),
  });
};

/**
 * Cierra una consulta y agenda su control en una sola transacción (ADR-0010, decisión 5; nivel 4). La
 * cita es del tipo CONTROL, el día de próximo control de la consulta, con el veterinario elegido (por
 * defecto el responsable). Si la cita no se puede agendar (cruce, mascota fallecida), nada se guarda.
 * Bloquea MASCOTA, REGISTRO_CLINICO y al veterinario, en el orden de LOCK_ORDER.
 */
export const closeConsultationWithControl = async ({ clrId, control, ctx, idempotencyKey }) => {
  const peek = await prisma.tbl_clinical_records.findFirst({ where: { clr_id: clrId, cli_id: ctx.cliId }, select: { pet_id: true, use_id_vet: true } });
  if (!peek) throw notFound("No se encontró la consulta.");
  const vetId = control.vetId || peek.use_id_vet;
  const slot = toSlot(control);
  return runIdempotent({
    target: historyIdempotencyTarget("Consulta cerrada y control agendado."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "close", control: { vetId, start: control.start, end: control.end || null, outsideHours: Boolean(control.outsideHours) } },
    execute: (historyIdempotency) =>
      withLockedTransaction({ MASCOTA: peek.pet_id, REGISTRO_CLINICO: clrId, USUARIO: vetId }, async (tx) => {
        const { consultation } = await closeLockedConsultation(tx, clrId, ctx, historyIdempotency);
        const nextControl = toDateOnly(consultation?.con_next_control_date ?? null);
        if (!nextControl) throw httpError(400, "La consulta no tiene fecha de próximo control.");
        const timezone = await clinicTimezone(tx, ctx);
        if (todayInTimezone(timezone, slot.start) !== nextControl) throw httpError(400, "La cita del control debe ser el día de próximo control de la consulta.");
        const aptId = await insertAppointment(
          tx,
          { petId: peek.pet_id, vetId, type: "CONTROL", ...slot, reason: "Control", comments: clean(control.comments), origin: clrId, outsideHours: Boolean(control.outsideHours) },
          ctx
        );
        return { message: "Consulta cerrada y control agendado.", aptId };
      }),
  });
};

/**
 * Citas de un rango (calendario por día, semana o mes), filtrables por veterinario y mascota; se
 * incluyen las que se cruzan con el rango. Tope de 62 días y 1000 citas.
 */
export const getAppointments = async ({ from, to, vetId, petId, states }, ctx) => {
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.getTime()) || toDate <= fromDate) throw httpError(400, "El rango de fechas no es válido.");
  if (toDate.getTime() - fromDate.getTime() > MAX_RANGE_DAYS * DAY_MS) throw httpError(400, `El rango admite hasta ${MAX_RANGE_DAYS} días.`);
  const rows = await prisma.tbl_appointments.findMany({
    where: {
      cli_id: ctx.cliId,
      apt_start: { lt: toDate },
      apt_end: { gt: fromDate },
      ...(vetId ? { use_id_vet: vetId } : {}),
      ...(petId ? { pet_id: petId } : {}),
      ...(states?.length ? { apt_state: { in: states } } : {}),
    },
    select: APPOINTMENT_SELECT,
    orderBy: [{ apt_start: "asc" }, { apt_id: "asc" }],
    take: 1000,
  });
  const now = new Date();
  return rows.map((row) => toDto(row, now));
};

/** Próximas citas activas de una mascota, para su ficha. */
export const getPetUpcomingAppointments = async (petId, ctx) => {
  const rows = await prisma.tbl_appointments.findMany({
    where: { cli_id: ctx.cliId, pet_id: petId, apt_state: { in: ACTIVE_STATES }, apt_end: { gt: new Date() } },
    select: APPOINTMENT_SELECT,
    orderBy: [{ apt_start: "asc" }, { apt_id: "asc" }],
    take: 20,
  });
  const now = new Date();
  return rows.map((row) => toDto(row, now));
};

/** Detalle con su historial (quién, cuándo, de qué estado a cuál, por qué). */
export const getAppointment = async (aptId, ctx) => {
  const row = await prisma.tbl_appointments.findFirst({ where: { apt_id: aptId, cli_id: ctx.cliId }, select: APPOINTMENT_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  const history = await prisma.tbl_appointment_history.findMany({
    where: { apt_id: aptId },
    select: { aph_id: true, aph_action: true, aph_state_from: true, aph_state_to: true, aph_reason: true, aph_create_at: true, created_by_user: USER_NAME_SELECT },
    orderBy: [{ aph_create_at: "asc" }, { aph_id: "asc" }],
  });
  return {
    ...toDto(row),
    history: history.map((entry) => ({
      aphId: entry.aph_id,
      action: entry.aph_action,
      stateFrom: entry.aph_state_from,
      stateTo: entry.aph_state_to,
      reason: entry.aph_reason,
      createdAt: entry.aph_create_at,
      createdByName: userFullName(entry.created_by_user),
    })),
  };
};

