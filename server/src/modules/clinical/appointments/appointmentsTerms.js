// Reglas puras de la agenda, sin BD (ADR-0013; STATE_MACHINE): tipos, estados, transiciones, qué admite
// cada estado, duración, cruces de horario y el mismo día de la clínica. Nada fuera de esta tabla
// cambia el estado de una cita.
import { todayInTimezone } from "../../../common/utils/date.utils.js";

export const APPOINTMENT_TYPES = Object.freeze(["CONSULTATION", "CONTROL", "VACCINATION", "DEWORMING"]);

export const APPOINTMENT_STATES = Object.freeze({
  SCHEDULED: "SCHEDULED",
  CONFIRMED: "CONFIRMED",
  ATTENDED: "ATTENDED",
  NO_SHOW: "NO_SHOW",
  CANCELLED: "CANCELLED",
});

/** Las que ocupan la agenda del veterinario (DOM-06). */
export const ACTIVE_STATES = Object.freeze([APPOINTMENT_STATES.SCHEDULED, APPOINTMENT_STATES.CONFIRMED]);

const { SCHEDULED, CONFIRMED, ATTENDED, NO_SHOW, CANCELLED } = APPOINTMENT_STATES;

/**
 * Transiciones con su acción del historial. `edit` cambia solo motivo, comentarios o tipo y deja el
 * estado; `reschedule` cambia hora o veterinario y vuelve a SCHEDULED (una confirmada se reconfirma).
 */
export const TRANSITIONS = Object.freeze({
  schedule: { from: [null], to: SCHEDULED, action: "CREATE" },
  edit: { from: ACTIVE_STATES, to: null, action: "EDIT" },
  reschedule: { from: ACTIVE_STATES, to: SCHEDULED, action: "RESCHEDULE" },
  confirm: { from: [SCHEDULED], to: CONFIRMED, action: "CONFIRM" },
  attend: { from: ACTIVE_STATES, to: ATTENDED, action: "ATTEND" },
  noShow: { from: ACTIVE_STATES, to: NO_SHOW, action: "NO_SHOW", afterStart: true },
  cancel: { from: ACTIVE_STATES, to: CANCELLED, action: "CANCEL", requiresReason: true },
});

const STATE_NAMES = Object.freeze({ SCHEDULED: "agendada", CONFIRMED: "confirmada", ATTENDED: "atendida", NO_SHOW: "marcada como inasistencia", CANCELLED: "cancelada" });
const ACTION_NAMES = Object.freeze({ schedule: "agendar", edit: "editar", reschedule: "reprogramar", confirm: "confirmar", attend: "atender", noShow: "marcar como inasistencia", cancel: "cancelar" });

/** La transición existe desde el estado actual; devuelve su regla con el estado destino resuelto. */
export const assertTransition = (name, current) => {
  const rule = TRANSITIONS[name];
  if (!rule || !rule.from.includes(current ?? null)) {
    throw Object.assign(new Error(`No se puede ${ACTION_NAMES[name] ?? name} una cita ${STATE_NAMES[current] ?? current}.`), { statusCode: 409 });
  }
  return { ...rule, to: rule.to ?? current };
};

/** Acciones que el estado permite ahora (el cliente las cruza con sus permisos). */
export const allowedActions = (appointment, now = new Date()) =>
  ["edit", "confirm", "attend", "noShow", "cancel"].filter((name) => {
    const rule = TRANSITIONS[name];
    if (!rule.from.includes(appointment.apt_state)) return false;
    return !rule.afterStart || now >= new Date(appointment.apt_start);
  });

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

/** Fila del historial de una transición ya verificada. */
export const historyRow = (name, fromState, ctx, reason = null) => {
  const rule = assertTransition(name, fromState);
  return {
    aph_action: rule.action,
    aph_state_from: fromState ?? null,
    aph_state_to: rule.to,
    aph_reason: rule.requiresReason ? String(reason).trim() : null,
    aph_operation_id: ctx.operationId,
    aph_create_by: ctx.useId,
  };
};
