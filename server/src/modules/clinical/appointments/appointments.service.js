// Agenda (ADR-0013, nivel 3 con operaciones de nivel 4). La cita es una raíz con alcance de clínica
// (cli_id de la sesión, ctx.cliId) y su máquina de estados en appointmentsTerms.js. Sin cruces por
// veterinario (DOM-06): agendar y reprogramar bloquean al veterinario (USUARIO) antes de validar.
// Dos operaciones entre módulos tienen aquí su dueño (CROSS_MODULE_OPERATION, regla 2):
//   - atender una cita crea la consulta o la vacunación ligada, en la misma transacción;
//   - cerrar una consulta con próximo control agenda la cita del control (ADR-0010, decisión 5).
// Toda cita nueva o reprogramada cabe en el horario de la clínica y del veterinario (ADR-0019, DOM-29),
// salvo la marcada "fuera de horario" (urgencia), con el permiso que verifica la ruta.
// Sala de espera (ADR-0022): llegó, deshacer, urgente, llegó sin cita y la sala del día. Una llegada sin
// cita (apt_walk_in) no reserva un hueco: no se valida contra el horario ni contra los cruces, y sus
// citas no bloquean a las agendadas (DOM-06 aplica a apt_walk_in = 0).
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { addDaysToDateOnly, todayInTimezone, toDateOnly, zonedToUtc } from "../../../common/utils/date.utils.js";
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
  APPOINTMENT_STATES,
  assertTransition,
  clinicTime,
  compareWaiting,
  defaultEnd,
  historyRow,
  isClinicToday,
  isValidCancelReason,
  PAST_TOLERANCE_MS,
  rangeProblem,
  stateBeforeCheckIn,
  WAITING_ROOM_COLUMNS,
  waitingMinutes,
  waitingRoomColumn,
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
  checkIn: AUDIT_OPERATIONS.CHECK_IN,
  undoCheckIn: AUDIT_OPERATIONS.UNDO_CHECK_IN,
  urgent: AUDIT_OPERATIONS.URGENT,
  walkIn: AUDIT_OPERATIONS.CREATE,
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
  apt_arrived_at: true,
  apt_walk_in: true,
  apt_urgent: true,
  clr_id_origin: true,
  clr_id_attention: true,
  apt_update_at: true,
  vet_user: USER_NAME_SELECT,
  tbl_pets: { select: { pet_name: true, pet_record_number: true, own_id: true, att_id_photo: true, tbl_owners: { select: { own_name: true, own_mobile: true } } } },
});

const toDto = (row, now = new Date(), timezone = "UTC") => ({
  aptId: row.apt_id,
  petId: row.pet_id,
  ownId: row.tbl_pets?.own_id ?? null,
  petName: row.tbl_pets?.pet_name ?? null,
  petRecordNumber: row.tbl_pets?.pet_record_number ?? null,
  petPhotoAttId: row.tbl_pets?.att_id_photo ?? null,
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
  arrivedAt: row.apt_arrived_at ?? null,
  walkIn: Boolean(row.apt_walk_in),
  urgent: Boolean(row.apt_urgent),
  originClrId: row.clr_id_origin,
  attentionClrId: row.clr_id_attention,
  updatedAt: row.apt_update_at,
  allowedActions: allowedActions(row, now, timezone),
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
 * agendada activa del veterinario (DOM-06; una en sala cuenta). Las llegadas sin cita no bloquean
 * (ADR-0022, decisión 3), y ellas nunca pasan por aquí. Quien llama bloqueó al veterinario: la consulta
 * de cruces ve lo confirmado por los demás. `exceptId` es la propia cita al reprogramar.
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
      apt_walk_in: false,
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

const writeHistory = (tx, aptId, name, fromState, ctx, { reason = null, historyIdempotency = {}, note = null, to = null } = {}) =>
  tx.tbl_appointment_history.create({
    data: { aph_id: newId(), apt_id: aptId, ...historyRow(name, fromState, ctx, reason, { to }), ...(note ? { aph_reason: note } : {}), ...historyIdempotency },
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
const REMINDER_CANCEL_REASONS = Object.freeze({
  cancel: "La cita se canceló.",
  noShow: "El propietario no asistió.",
  attend: "La cita ya se atendió.",
  checkIn: "La mascota ya llegó a la clínica.",
});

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

// ---------------------------------------------------------------------------------------------
// Sala de espera (ADR-0022): llegó, deshacer, urgente y llegó sin cita.
// ---------------------------------------------------------------------------------------------

const NOT_TODAY = Object.freeze({
  checkIn: "La llegada se marca el día de la cita.",
  undoCheckIn: "La llegada solo se deshace el mismo día.",
});
const URGENT_NOTE = "Urgente";

/** Transición de la sala bajo el bloqueo de la CITA, con historial (y su clave de idempotencia) y bitácora. */
const roomTransition = ({ name, message, aptId, ctx, idempotencyKey, payload, apply }) =>
  runIdempotent({
    target: historyTarget(message),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { aptId, action: name, ...payload },
    execute: (historyIdempotency) =>
      withLockedTransaction({ CITA: aptId }, async (tx) => {
        const before = await findLockedAppointment(tx, aptId, ctx);
        const rule = assertTransition(name, before.apt_state);
        if (rule.sameDay && !isClinicToday(before.apt_start, await clinicTimezone(tx, ctx))) throw httpError(409, NOT_TODAY[name]);
        const result = await apply(tx, before);
        if (!result) return { message: "No había cambios." };
        await tx.tbl_appointments.update({ where: { apt_id: aptId }, data: { ...result.data, apt_update_by: ctx.useId } });
        await writeHistory(tx, aptId, name, before.apt_state, ctx, { historyIdempotency, note: result.note ?? null, to: result.data.apt_state ?? null });
        await audit(tx, aptId, name, ctx, result.changes);
        return { message };
      }),
  });

/**
 * Llegó (ADR-0022, decisión 1): agendada o confirmada → en sala, solo el día de la cita, con la hora de
 * llegada; opcionalmente urgente. Cancela el aviso pendiente de la cita (decisión 7). Una segunda
 * llegada responde 409 "La cita ya está en sala.".
 */
export const checkInAppointment = ({ aptId, urgent = false, ctx, idempotencyKey }) =>
  roomTransition({
    name: "checkIn",
    message: "Llegada registrada.",
    aptId,
    ctx,
    idempotencyKey,
    payload: { urgent: Boolean(urgent) },
    apply: async (tx, before) => {
      const arrivedAt = new Date();
      await cancelAppointmentReminders(tx, aptId, REMINDER_CANCEL_REASONS.checkIn, ctx);
      return {
        data: { apt_state: APPOINTMENT_STATES.ARRIVED, apt_arrived_at: arrivedAt, apt_urgent: Boolean(urgent) },
        note: urgent ? URGENT_NOTE : null,
        changes: [
          { field: "apt_state", oldValue: before.apt_state, newValue: APPOINTMENT_STATES.ARRIVED },
          { field: "apt_arrived_at", oldValue: null, newValue: arrivedAt.toISOString() },
          ...(urgent ? [{ field: "apt_urgent", oldValue: "0", newValue: "1" }] : []),
        ],
      };
    },
  });

/**
 * Deshacer la llegada: en sala → el estado de antes de su último CHECK_IN, el mismo día, borrando la hora
 * de llegada y la marca de urgente. Una llegada sin cita no se deshace: se cancela.
 */
export const undoCheckInAppointment = ({ aptId, ctx, idempotencyKey }) =>
  roomTransition({
    name: "undoCheckIn",
    message: "Llegada deshecha.",
    aptId,
    ctx,
    idempotencyKey,
    payload: {},
    apply: async (tx, before) => {
      if (before.apt_walk_in) throw httpError(409, "Una llegada sin cita no se deshace: cancélala con su motivo.");
      const history = await tx.tbl_appointment_history.findMany({
        where: { apt_id: aptId },
        select: { aph_action: true, aph_state_from: true },
        orderBy: [{ aph_create_at: "asc" }, { aph_id: "asc" }],
      });
      const previous = stateBeforeCheckIn(history);
      return {
        data: { apt_state: previous, apt_arrived_at: null, apt_urgent: false },
        changes: [
          { field: "apt_state", oldValue: before.apt_state, newValue: previous },
          { field: "apt_arrived_at", oldValue: text(before.apt_arrived_at), newValue: null },
          ...(before.apt_urgent ? [{ field: "apt_urgent", oldValue: "1", newValue: "0" }] : []),
        ],
      };
    },
  });

/** Marca o quita "urgente" a una cita en sala (decisión 4): las urgentes van primero. */
export const setUrgentAppointment = ({ aptId, urgent, ctx, idempotencyKey }) =>
  roomTransition({
    name: "urgent",
    message: urgent ? "Marcada como urgente." : "Ya no es urgente.",
    aptId,
    ctx,
    idempotencyKey,
    payload: { urgent: Boolean(urgent) },
    apply: async (_tx, before) => {
      if (Boolean(before.apt_urgent) === Boolean(urgent)) return null;
      return {
        data: { apt_urgent: Boolean(urgent) },
        note: urgent ? "Marcada como urgente" : "Ya no es urgente",
        changes: [{ field: "apt_urgent", oldValue: before.apt_urgent ? "1" : "0", newValue: urgent ? "1" : "0" }],
      };
    },
  });

const WALK_IN_IDEMPOTENCY = Object.freeze({ ...CREATE_IDEMPOTENCY, replay: (row) => ({ message: "Llegada sin cita registrada.", aptId: row.apt_id }) });
const WALK_IN_NOTE = "Llegó sin cita";

/**
 * Llegó sin cita (decisión 3): crea una cita marcada (apt_walk_in), con inicio ahora, 30 minutos, ya en
 * sala con la hora de llegada, opcionalmente urgente. No reserva un hueco: no valida el horario, los
 * cruces ni "no en el pasado". Mascota viva y veterinario activo con tarjeta. Bloquea la MASCOTA.
 */
export const walkInAppointment = ({ petId, vetId, type, reason, urgent = false, ctx, idempotencyKey }) => {
  const content = { petId, vetId, type, reason: clean(reason), urgent: Boolean(urgent) };
  return runIdempotent({
    target: WALK_IN_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: content,
    execute: (idempotencyData) =>
      withLockedTransaction({ MASCOTA: petId }, async (tx) => {
        await assertPetCanBook(tx, petId, ctx);
        await assertVet(tx, vetId, ctx);
        const now = new Date();
        now.setMilliseconds(0);
        const aptId = newId();
        const rule = assertTransition("walkIn", null);
        const row = {
          apt_id: aptId,
          cli_id: ctx.cliId,
          pet_id: petId,
          use_id_vet: vetId,
          apt_type: type,
          apt_state: rule.to,
          apt_start: now,
          apt_end: defaultEnd(now),
          apt_reason: content.reason,
          apt_comments: null,
          apt_arrived_at: now,
          apt_walk_in: true,
          apt_urgent: content.urgent,
          sta_id: ACTIVE_STATUS,
          ...idempotencyData,
          apt_create_by: ctx.useId,
          apt_update_by: ctx.useId,
        };
        await tx.tbl_appointments.create({ data: row });
        await writeHistory(tx, aptId, "walkIn", null, ctx, { note: content.urgent ? `${WALK_IN_NOTE} · ${URGENT_NOTE.toLowerCase()}` : WALK_IN_NOTE });
        await audit(tx, aptId, "walkIn", ctx, [
          { field: "pet_id", oldValue: null, newValue: petId },
          ...changesBetween(null, row, [...SLOT_COLUMNS, ...CONTENT_COLUMNS]),
          { field: "apt_state", oldValue: null, newValue: rule.to },
          { field: "apt_walk_in", oldValue: null, newValue: "1" },
          ...(content.urgent ? [{ field: "apt_urgent", oldValue: null, newValue: "1" }] : []),
        ]);
        return { message: "Llegada sin cita registrada.", aptId };
      }),
  });
};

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
  const timezone = await clinicTimezone(prisma, ctx);
  return rows.map((row) => toDto(row, now, timezone));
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
  const timezone = await clinicTimezone(prisma, ctx);
  return rows.map((row) => toDto(row, now, timezone));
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
  const timezone = await clinicTimezone(prisma, ctx);
  return {
    ...toDto(row, new Date(), timezone),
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


const ROOM_SELECT = Object.freeze({
  ...APPOINTMENT_SELECT,
  attention_record: { select: { clr_state: true, clr_type: true, clr_attended_at: true } },
});
const ROOM_STATES = Object.freeze([...ACTIVE_STATES, APPOINTMENT_STATES.ATTENDED]);
const CHARGING_SALE_STATES = Object.freeze(["OPEN", "PAID"]);

/** Atenciones de la lista que ya están en una venta abierta o pagada (para no ofrecer "Cobrar" otra vez). */
const recordsWithSale = async (clrIds) => {
  if (clrIds.length === 0) return new Set();
  const lines = await prisma.tbl_sale_lines.findMany({
    where: { clr_id: { in: clrIds }, tbl_sales: { sal_state: { in: CHARGING_SALE_STATES } } },
    select: { clr_id: true },
  });
  return new Set(lines.map((line) => line.clr_id));
};

/**
 * Sala de espera del día de la clínica, en su zona (ADR-0022, decisión 5), filtrable por veterinario: por
 * llegar (agendadas y confirmadas, por hora), en sala (con los minutos de espera; urgentes primero y luego
 * por llegada), en atención (atendidas con el registro abierto) y atendidos hoy (registro cerrado, con
 * la marca de si ya tienen venta). También cuántos esperan y la espera más larga, para el inicio.
 */
export const listWaitingRoom = async ({ vetId } = {}, ctx) => {
  const timezone = await clinicTimezone(prisma, ctx);
  const now = new Date();
  const today = todayInTimezone(timezone, now);
  const rows = await prisma.tbl_appointments.findMany({
    where: {
      cli_id: ctx.cliId,
      apt_state: { in: ROOM_STATES },
      apt_start: { gte: zonedToUtc(today, 0, timezone), lt: zonedToUtc(addDaysToDateOnly(today, 1), 0, timezone) },
      ...(vetId ? { use_id_vet: vetId } : {}),
    },
    select: ROOM_SELECT,
    orderBy: [{ apt_start: "asc" }, { apt_id: "asc" }],
    take: 1000,
  });
  const charged = await recordsWithSale(rows.filter((row) => row.attention_record?.clr_state === "CLOSED").map((row) => row.clr_id_attention));
  const columns = Object.fromEntries(Object.values(WAITING_ROOM_COLUMNS).map((column) => [column, []]));
  for (const row of rows) {
    const record = row.attention_record ?? null;
    const column = waitingRoomColumn(row.apt_state, record?.clr_state ?? null);
    if (!column) continue;
    columns[column].push({
      ...toDto(row, now, timezone),
      waitingMinutes: column === WAITING_ROOM_COLUMNS.WAITING ? waitingMinutes(row.apt_arrived_at, now) : null,
      recordState: record?.clr_state ?? null,
      recordType: record?.clr_type ?? null,
      attentionStartedAt: record?.clr_attended_at ?? null,
      hasSale: row.clr_id_attention ? charged.has(row.clr_id_attention) : false,
    });
  }
  columns.waiting.sort(compareWaiting);
  columns.inAttention.sort((a, b) => new Date(a.attentionStartedAt).getTime() - new Date(b.attentionStartedAt).getTime());
  return {
    date: today,
    ...columns,
    waitingCount: columns.waiting.length,
    longestWaitMinutes: columns.waiting.reduce((longest, item) => Math.max(longest, item.waitingMinutes), 0),
  };
};
