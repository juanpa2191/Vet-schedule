// Reglas puras de la agenda, sin BD (ADR-0013, ADR-0022; STATE_MACHINE): tipos, estados, transiciones,
// qué admite cada estado, duración, cruces de horario, el mismo día de la clínica y la sala de espera.
// Nada fuera de esta tabla cambia el estado de una cita.
import { todayInTimezone } from "../../../common/utils/date.utils.js";

export const APPOINTMENT_TYPES = Object.freeze(["CONSULTATION", "CONTROL", "VACCINATION", "DEWORMING"]);

export const APPOINTMENT_STATES = Object.freeze({
  SCHEDULED: "SCHEDULED",
  CONFIRMED: "CONFIRMED",
  ARRIVED: "ARRIVED",
  ATTENDED: "ATTENDED",
  NO_SHOW: "NO_SHOW",
  CANCELLED: "CANCELLED",
});

const { SCHEDULED, CONFIRMED, ARRIVED, ATTENDED, NO_SHOW, CANCELLED } = APPOINTMENT_STATES;

/** Agendadas o confirmadas: todavía no llegan. Admiten reprogramar, confirmar, llegó e inasistencia. */
export const BOOKED_STATES = Object.freeze([SCHEDULED, CONFIRMED]);

/** Las que ocupan la agenda del veterinario (DOM-06): agendadas, confirmadas y en sala (ADR-0022, decisión 1). */
export const ACTIVE_STATES = Object.freeze([SCHEDULED, CONFIRMED, ARRIVED]);

/**
 * Transiciones con su acción del historial. `edit` cambia solo motivo, comentarios o tipo y deja el
 * estado; `reschedule` cambia hora o veterinario y vuelve a SCHEDULED (una confirmada se reconfirma; una
 * en sala, solo después de deshacer la llegada). `sameDay`: solo el día de la cita en la zona de la
 * clínica. `undoCheckIn` vuelve al estado anterior a la llegada, que decide quien llama
 * (`stateBeforeCheckIn`); `urgent` no cambia el estado.
 */
export const TRANSITIONS = Object.freeze({
  schedule: { from: [null], to: SCHEDULED, action: "CREATE" },
  walkIn: { from: [null], to: ARRIVED, action: "CREATE" },
  edit: { from: ACTIVE_STATES, to: null, action: "EDIT" },
  reschedule: { from: BOOKED_STATES, to: SCHEDULED, action: "RESCHEDULE" },
  confirm: { from: [SCHEDULED], to: CONFIRMED, action: "CONFIRM" },
  checkIn: { from: BOOKED_STATES, to: ARRIVED, action: "CHECK_IN", sameDay: true },
  undoCheckIn: { from: [ARRIVED], to: null, action: "UNDO_CHECK_IN", sameDay: true },
  urgent: { from: [ARRIVED], to: null, action: "URGENT" },
  attend: { from: ACTIVE_STATES, to: ATTENDED, action: "ATTEND" },
  noShow: { from: BOOKED_STATES, to: NO_SHOW, action: "NO_SHOW", afterStart: true },
  cancel: { from: ACTIVE_STATES, to: CANCELLED, action: "CANCEL", requiresReason: true },
});

const STATE_NAMES = Object.freeze({
  SCHEDULED: "agendada",
  CONFIRMED: "confirmada",
  ARRIVED: "en sala",
  ATTENDED: "atendida",
  NO_SHOW: "marcada como inasistencia",
  CANCELLED: "cancelada",
});
const ACTION_NAMES = Object.freeze({
  schedule: "agendar",
  walkIn: "registrar sin cita",
  edit: "editar",
  reschedule: "reprogramar",
  confirm: "confirmar",
  checkIn: "marcar la llegada de",
  undoCheckIn: "deshacer la llegada de",
  urgent: "marcar como urgente",
  attend: "atender",
  noShow: "marcar como inasistencia",
  cancel: "cancelar",
});

/** Mensaje de la segunda llegada de una misma cita (ADR-0022, "Concurrencia"). */
export const ALREADY_ARRIVED = "La cita ya está en sala.";

/**
 * La transición existe desde el estado actual; devuelve su regla con el estado destino resuelto. Una
 * llegada sobre una cita que ya está en sala responde el mensaje propio de ADR-0022.
 */
export const assertTransition = (name, current) => {
  const rule = TRANSITIONS[name];
  if (!rule || !rule.from.includes(current ?? null)) {
    const message = name === "checkIn" && current === ARRIVED ? ALREADY_ARRIVED : `No se puede ${ACTION_NAMES[name] ?? name} una cita ${STATE_NAMES[current] ?? current}.`;
    throw Object.assign(new Error(message), { statusCode: 409 });
  }
  return { ...rule, to: rule.to ?? current };
};

/** La cita es hoy en la zona de la clínica (llegó y deshacer, ADR-0022, decisión 1). */
export const isClinicToday = (start, timezone, now = new Date()) => todayInTimezone(timezone, new Date(start)) === todayInTimezone(timezone, now);

const ACTION_ORDER = Object.freeze(["edit", "confirm", "checkIn", "undoCheckIn", "urgent", "attend", "noShow", "cancel"]);

/**
 * Acciones que el estado permite ahora (el cliente las cruza con sus permisos). Llegó y deshacer, solo el
 * día de la cita en la zona de la clínica; una llegada sin cita no se deshace (nunca estuvo agendada).
 */
export const allowedActions = (appointment, now = new Date(), timezone = "UTC") =>
  ACTION_ORDER.filter((name) => {
    const rule = TRANSITIONS[name];
    if (!rule.from.includes(appointment.apt_state)) return false;
    if (name === "undoCheckIn" && appointment.apt_walk_in) return false;
    if (rule.sameDay && !isClinicToday(appointment.apt_start, timezone, now)) return false;
    return !rule.afterStart || now >= new Date(appointment.apt_start);
  });

/**
 * Estado al que vuelve una cita al deshacer la llegada: el de antes de su último CHECK_IN del historial
 * (agendada o confirmada). Sin esa línea, agendada.
 */
export const stateBeforeCheckIn = (history) => {
  const last = [...(history ?? [])].reverse().find((entry) => entry.aph_action === "CHECK_IN");
  return BOOKED_STATES.includes(last?.aph_state_from) ? last.aph_state_from : SCHEDULED;
};

/** Columnas de la sala de espera (ADR-0022, decisión 5). */
export const WAITING_ROOM_COLUMNS = Object.freeze({ UPCOMING: "upcoming", WAITING: "waiting", IN_ATTENTION: "inAttention", ATTENDED: "attended" });

/**
 * Columna de una cita del día. "En atención" no es un estado: es una cita atendida cuyo registro ligado
 * sigue abierto (decisión 2); con el registro cerrado o anulado, ya está atendida. Inasistencias y
 * canceladas no van a la sala.
 */
export const waitingRoomColumn = (state, recordState = null) => {
  if (BOOKED_STATES.includes(state)) return WAITING_ROOM_COLUMNS.UPCOMING;
  if (state === ARRIVED) return WAITING_ROOM_COLUMNS.WAITING;
  if (state === ATTENDED) return recordState === "OPEN" ? WAITING_ROOM_COLUMNS.IN_ATTENTION : WAITING_ROOM_COLUMNS.ATTENDED;
  return null;
};

/** Minutos enteros esperando desde la llegada. */
export const waitingMinutes = (arrivedAt, now = new Date()) => (arrivedAt ? Math.max(0, Math.floor((now.getTime() - new Date(arrivedAt).getTime()) / 60000)) : 0);

/** Orden de la sala: urgentes primero y luego por hora de llegada (decisión 4). */
export const compareWaiting = (a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)) || new Date(a.arrivedAt).getTime() - new Date(b.arrivedAt).getTime();

export const WALK_IN_REASON_MIN = 3;
export const WALK_IN_REASON_MAX = 300;

export const DEFAULT_MINUTES = 30;
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 8 * 60;
export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 300;
const MINUTE_MS = 60 * 1000;
// Tolerancia para "ahora" frente a relojes un poco adelantados o atrasados.
export const PAST_TOLERANCE_MS = 5 * MINUTE_MS;

/** Fin por defecto: el inicio más 30 minutos (ADR-0013, decisión 5). */
export const defaultEnd = (start) => new Date(new Date(start).getTime() + DEFAULT_MINUTES * MINUTE_MS);

/**
 * Inicio y fin válidos (ADR-0013, "Validaciones"): fin después del inicio, de 5 minutos a 8 horas, y
 * los dos en el mismo día de la clínica. Devuelve el mensaje del problema, o null.
 */
export const rangeProblem = (start, end, timezone) => {
  const minutes = (end.getTime() - start.getTime()) / MINUTE_MS;
  if (minutes <= 0 || Number.isNaN(minutes)) return "La hora de fin debe ser posterior a la de inicio.";
  if (minutes < MIN_MINUTES || minutes > MAX_MINUTES) return "La cita dura de 5 minutos a 8 horas.";
  if (todayInTimezone(timezone, start) !== todayInTimezone(timezone, new Date(end.getTime() - 1))) return "La cita empieza y termina el mismo día.";
  return null;
};

/** Dos rangos [inicio, fin) se cruzan; uno que empieza cuando el otro termina no se cruza. */
export const overlaps = (a, b) => new Date(a.start) < new Date(b.end) && new Date(b.start) < new Date(a.end);

/** Motivo de cancelación: de 5 a 300 caracteres, sin contar los espacios de los extremos. */
export const isValidCancelReason = (reason) => {
  const length = String(reason ?? "").trim().length;
  return length >= CANCEL_REASON_MIN && length <= CANCEL_REASON_MAX;
};

/** Hora en la zona de la clínica para los mensajes: "10:30". */
export const clinicTime = (date, timezone) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: timezone || "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(date));

/** Fila del historial de una transición ya verificada. `to` fija el destino que decide quien llama (deshacer la llegada). */
export const historyRow = (name, fromState, ctx, reason = null, { to = null } = {}) => {
  const rule = assertTransition(name, fromState);
  return {
    aph_action: rule.action,
    aph_state_from: fromState ?? null,
    aph_state_to: to ?? rule.to,
    aph_reason: rule.requiresReason ? String(reason).trim() : null,
    aph_operation_id: ctx.operationId,
    aph_create_by: ctx.useId,
  };
};
