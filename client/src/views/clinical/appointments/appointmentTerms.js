// Textos y colores de la agenda (ADR-0013) y de la sala de espera (ADR-0022). Estados y reglas los define
// el servidor.
import { paginationPetsAPI } from 'api/requests/petsApi';
import { fDateTime } from 'utils/formatDate';

export const TYPE_OPTIONS = [
  { value: 'CONSULTATION', label: 'Consulta' },
  { value: 'CONTROL', label: 'Control' },
  { value: 'VACCINATION', label: 'Vacunación' },
  { value: 'DEWORMING', label: 'Desparasitación' }
];

export const TYPE_LABELS = Object.fromEntries(TYPE_OPTIONS.map((option) => [option.value, option.label]));

export const STATE_LABELS = {
  SCHEDULED: 'Agendada',
  CONFIRMED: 'Confirmada',
  ARRIVED: 'En sala',
  ATTENDED: 'Atendida',
  NO_SHOW: 'No asistió',
  CANCELLED: 'Cancelada'
};

/** Color del calendario por estado (claves de la paleta: EventCalendar no acepta hex). */
export const STATE_COLORS = { SCHEDULED: 'info', CONFIRMED: 'primary', ARRIVED: 'warning', ATTENDED: 'success', NO_SHOW: 'warning', CANCELLED: 'secondary' };

/** Color del Chip por estado. */
export const STATE_CHIP_COLORS = { SCHEDULED: 'info', CONFIRMED: 'primary', ARRIVED: 'warning', ATTENDED: 'success', NO_SHOW: 'warning', CANCELLED: 'default' };

/** Color de una cita en el calendario: una urgente en sala resalta (ADR-0022, decisión 4). */
export const appointmentColor = (apt) => (apt.state === 'ARRIVED' && apt.urgent ? 'error' : STATE_COLORS[apt.state]);

export const URGENT_LABEL = 'Urgente';
export const WALK_IN_LABEL = 'Sin cita';

export const ACTION_LABELS = {
  CREATE: 'Agendada',
  EDIT: 'Editada',
  RESCHEDULE: 'Reprogramada',
  CONFIRM: 'Confirmada',
  ATTEND: 'Atendida',
  NO_SHOW: 'No asistió',
  CANCEL: 'Cancelada',
  CHECK_IN: 'Llegó',
  UNDO_CHECK_IN: 'Llegada deshecha',
  URGENT: 'Urgente'
};

export const DEFAULT_MINUTES = 30;
// Marca de una cita agendada fuera del horario de atención como urgencia (ADR-0019, decisión 6).
export const OUTSIDE_HOURS_LABEL = 'Fuera de horario (urgencia)';
export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 300;

/** Minutos entre dos ISO (para mostrar la duración al editar). */
export const minutesBetween = (start, end) => Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);

/** ISO del fin desde el inicio y la duración en minutos. */
export const endFrom = (start, minutes) => new Date(new Date(start).getTime() + minutes * 60000).toISOString();

/**
 * Rango que pide el calendario según lo que muestra: react-big-calendar entrega una lista de días
 * (semana, día) o { start, end } (mes, agenda). Devuelve { from, to } en ISO, con el último día entero.
 */
export const rangeFromCalendar = (range) => {
  const days = Array.isArray(range) ? range : [range.start, range.end];
  const from = new Date(days[0]);
  from.setHours(0, 0, 0, 0);
  const to = new Date(days.at(-1));
  to.setHours(0, 0, 0, 0);
  to.setDate(to.getDate() + 1);
  return { from: from.toISOString(), to: to.toISOString() };
};

/** La semana actual, de lunes a lunes, para la primera carga (el calendario no avisa al abrir). */
export const currentWeekRange = (today = new Date()) => {
  const monday = new Date(today);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const nextMonday = new Date(monday);
  nextMonday.setDate(nextMonday.getDate() + 7);
  // Un margen de una semana a cada lado cubre la vista de mes y la agenda iniciales.
  monday.setDate(monday.getDate() - 7);
  nextMonday.setDate(nextMonday.getDate() + 28);
  return { from: monday.toISOString(), to: nextMonday.toISOString() };
};

/** Búsqueda de mascotas para el selector (nombre, historia o propietario). */
export const searchPets = async (text) => {
  const { data } = await paginationPetsAPI({ search: text || undefined, first: 0, rows: 20 });
  return data.results
    .filter((pet) => !pet.deceasedAt && pet.staId === 1)
    .map((pet) => ({ value: pet.petId, label: `${pet.name} · historia ${pet.recordNumber} · ${pet.ownerName ?? ''}`.trim() }));
};

// ---------------------------------------------------------------------------------------------
// Sala de espera (ADR-0022, decisión 5). Las columnas las arma el servidor (`list_waiting_room`).
// ---------------------------------------------------------------------------------------------

export const WAITING_ROOM_COLUMNS = [
  { key: 'upcoming', label: 'Por llegar', empty: 'Nadie más citado para hoy.' },
  { key: 'waiting', label: 'En sala', empty: 'Nadie esperando.' },
  { key: 'inAttention', label: 'En atención', empty: 'Nadie en atención.' },
  { key: 'attended', label: 'Atendidos hoy', empty: 'Todavía no hay atendidos hoy.' }
];

/** La sala se actualiza sola cada 30 segundos y al volver a la pestaña (decisión 5), sin tiempo real. */
export const ROOM_REFRESH_MS = 30_000;

/** Motivo prellenado de "Se fue" (decisión 1: se cancela con motivo). */
export const LEFT_REASON = 'Se fue sin ser atendido';
export const WALK_IN_REASON_MIN = 3;
export const WALK_IN_REASON_MAX = 300;

/** Hora local de un ISO: "10:30". */
export const timeOf = (iso) => fDateTime(iso).slice(-5);

/** Duración de una espera: "menos de un minuto", "12 min", "1 h", "1 h 5 min". */
export const waitDuration = (minutes) => {
  if (!minutes || minutes < 1) return 'menos de un minuto';
  if (minutes < 60) return `${minutes} min`;
  const hours = `${Math.floor(minutes / 60)} h`;
  return minutes % 60 ? `${hours} ${minutes % 60} min` : hours;
};

/** Espera de una tarjeta de la sala: "Recién llegó", "Espera 12 min". */
export const waitText = (minutes) => (!minutes || minutes < 1 ? 'Recién llegó' : `Espera ${waitDuration(minutes)}`);

/** Pone primero las citas del veterinario que mira la sala, sin cambiar el orden de lo demás. */
export const ownFirst = (items, useId) =>
  useId ? [...items.filter((apt) => apt.vetId === useId), ...items.filter((apt) => apt.vetId !== useId)] : items;
