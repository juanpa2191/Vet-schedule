// Reglas puras del horario de atención (ADR-0019), sin BD: tramos en minutos desde la medianoche local,
// validación de un horario semanal, qué queda abierto un día (clínica ∩ veterinario − cierres −
// ausencias), si una cita cabe y por qué no, y las horas libres para sugerir. Día 8 = festivo de Colombia.

export const HOLIDAY_WEEKDAY = 8;
export const WEEKDAYS = Object.freeze([1, 2, 3, 4, 5, 6, 7, HOLIDAY_WEEKDAY]);
export const MAX_RANGES_PER_DAY = 4;
export const TIME_STEP_MINUTES = 5;
export const SLOT_STEP_MINUTES = 15;
export const REASON_MIN = 3;
export const REASON_MAX = 120;
export const MAX_ABSENCE_DAYS = 365;
export const DAY_MINUTES = 24 * 60;

/** Horario inicial de toda clínica (decisión 7): lunes a viernes de 8:00 a 18:00 y sábado de 8:00 a 12:00. */
export const DEFAULT_CLINIC_HOURS = Object.freeze([
  ...[1, 2, 3, 4, 5].map((weekday) => Object.freeze({ weekday, open: "08:00", close: "18:00" })),
  Object.freeze({ weekday: 6, open: "08:00", close: "12:00" }),
]);

const WEEKDAY_PLURALS = Object.freeze({ 1: "lunes", 2: "martes", 3: "miércoles", 4: "jueves", 5: "viernes", 6: "sábados", 7: "domingos", 8: "festivos" });
const MONTHS = Object.freeze(["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]);

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "08:30" válida en pasos de 5 minutos. */
export const isTime = (value) => {
  const match = TIME.exec(String(value ?? ""));
  return Boolean(match) && Number(match[2]) % TIME_STEP_MINUTES === 0;
};

export const toMinutes = (hhmm) => {
  const [hours, minutes] = String(hhmm).split(":").map(Number);
  return hours * 60 + minutes;
};

/** 480 → "08:00" (forma de la API y de las columnas TIME). */
export const minutesToTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** 480 → "8:00" (forma de los mensajes). */
export const timeLabel = (minutes) => (minutes >= DAY_MINUTES ? "24:00" : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`);

/** "08:30" → Date para una columna TIME de Prisma (se guarda solo la hora). */
export const timeToColumn = (hhmm) => new Date(`1970-01-01T${hhmm}:00.000Z`);

/** Date de una columna TIME → "08:30". */
export const columnToTime = (date) => (date ? new Date(date).toISOString().slice(11, 16) : null);

/** "2026-12-25" → "25 dic 2026". */
export const dateLabel = (dateOnly) => {
  const [year, month, day] = String(dateOnly).split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};

export const weekdayPlural = (weekday) => WEEKDAY_PLURALS[weekday] ?? "";

/** Día ISO (1 = lunes … 7 = domingo) de una fecha "AAAA-MM-DD". */
export const weekdayOf = (dateOnly) => new Date(`${dateOnly}T00:00:00.000Z`).getUTCDay() || 7;

const singleRangeProblem = (range) => {
  if (!WEEKDAYS.includes(Number(range?.weekday))) return "El día del horario no es válido.";
  if (!isTime(range.open) || !isTime(range.close)) return "Las horas del horario van en formato HH:MM, en pasos de 5 minutos.";
  if (toMinutes(range.open) >= toMinutes(range.close)) return `En los ${weekdayPlural(range.weekday)}, la apertura debe ser antes del cierre.`;
  return null;
};

/**
 * Problema de un horario semanal [{ weekday, open, close }] o null: día válido, horas en pasos de 5
 * minutos, apertura antes del cierre, hasta 4 tramos por día y sin cruces dentro del mismo día.
 */
export const hoursProblem = (hours) => {
  if (!Array.isArray(hours)) return "El horario no es válido.";
  const byDay = new Map();
  for (const range of hours) {
    const problem = singleRangeProblem(range);
    if (problem) return problem;
    const list = byDay.get(Number(range.weekday)) ?? [];
    list.push({ start: toMinutes(range.open), end: toMinutes(range.close) });
    byDay.set(Number(range.weekday), list);
  }
  for (const [weekday, list] of byDay) {
    if (list.length > MAX_RANGES_PER_DAY) return `Cada día admite hasta ${MAX_RANGES_PER_DAY} tramos.`;
    const sorted = [...list].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].start < sorted[i - 1].end) return `En los ${weekdayPlural(weekday)} hay tramos que se cruzan.`;
    }
  }
  return null;
};

/** Tramos de un día, ordenados, desde filas { weekday, open, close } en "HH:MM". */
export const rangesForDay = (hours, weekday) =>
  hours
    .filter((range) => Number(range.weekday) === weekday)
    .map((range) => ({ start: toMinutes(range.open), end: toMinutes(range.close) }))
    .sort((a, b) => a.start - b.start);

/** Intersección de dos listas de tramos. */
export const intersectRanges = (a, b) =>
  a.flatMap((x) => b.map((y) => ({ start: Math.max(x.start, y.start), end: Math.min(x.end, y.end) }))).filter((r) => r.start < r.end).sort((p, q) => p.start - q.start);

/** Los tramos menos un corte [start, end). */
export const subtractRange = (ranges, cut) =>
  ranges.flatMap((range) => {
    if (cut.end <= range.start || cut.start >= range.end) return [range];
    return [
      ...(cut.start > range.start ? [{ start: range.start, end: cut.start }] : []),
      ...(cut.end < range.end ? [{ start: cut.end, end: range.end }] : []),
    ];
  });

const overlapsRange = (a, b) => a.start < b.end && b.start < a.end;
const inside = (slot, ranges) => ranges.some((range) => range.start <= slot.start && slot.end <= range.end);

/** "de 8:00 a 12:00 y de 14:00 a 18:00". */
export const rangesLabel = (ranges) => {
  const parts = ranges.map((range) => `de ${timeLabel(range.start)} a ${timeLabel(range.end)}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}` : (parts[0] ?? "");
};

/**
 * Lo abierto un día para un veterinario: tramos de la clínica (los del día 8 si es festivo), por el
 * horario propio del veterinario si lo tiene (`vetRanges` no nulo), menos cierres y ausencias.
 * `closures` y `absences` son tramos { start, end } en minutos del día.
 */
export const openRanges = ({ clinicRanges, vetRanges = null, closures = [], absences = [] }) => {
  let open = vetRanges === null ? clinicRanges : intersectRanges(clinicRanges, vetRanges);
  for (const cut of [...closures, ...absences]) open = subtractRange(open, cut);
  return open;
};

/**
 * Por qué una cita [startMin, endMin) del día `date` no cabe, o null si cabe (DOM-29). `day` trae
 * weekday, holiday ({ name } o null), clinicRanges, vetRanges (null = usa el de la clínica), closures
 * [{ start, end, reason, fullDay }] y absences [{ start, end, untilLabel }]; `vetName` para los mensajes.
 */
export const scheduleProblem = ({ date, startMin, endMin, day, vetName }) => {
  const slot = { start: startMin, end: endMin };
  const when = dateLabel(date);
  const fullClosure = day.closures.find((closure) => closure.fullDay);
  if (fullClosure) return `La clínica cierra el ${when}: ${fullClosure.reason}.`;
  if (day.clinicRanges.length === 0) {
    return day.holiday ? `El ${when} es festivo (${day.holiday.name}) y la clínica no atiende.` : `La clínica no atiende los ${weekdayPlural(day.weekday)}.`;
  }
  if (!inside(slot, day.clinicRanges)) return `La clínica atiende el ${when} ${rangesLabel(day.clinicRanges)}.`;
  if (day.vetRanges !== null) {
    const vetOpen = intersectRanges(day.clinicRanges, day.vetRanges);
    const dayName = day.holiday ? "festivos" : weekdayPlural(day.weekday);
    if (vetOpen.length === 0) return `${vetName} no atiende los ${dayName}.`;
    if (!inside(slot, vetOpen)) return `${vetName} atiende el ${when} ${rangesLabel(vetOpen)}.`;
  }
  const partial = day.closures.find((closure) => overlapsRange(slot, closure));
  if (partial) return `La clínica cierra de ${timeLabel(partial.start)} a ${timeLabel(partial.end)} ese día: ${partial.reason}.`;
  const absence = day.absences.find((item) => overlapsRange(slot, item));
  if (absence) return `${vetName} está ausente hasta el ${absence.untilLabel}.`;
  return null;
};

/**
 * Inicios posibles en pasos de 15 minutos para una cita de `minutes` dentro de lo abierto, sin cruzar
 * lo ocupado (`busy`, tramos en minutos) y desde `fromMin` (ahora, si es hoy).
 */
export const freeSlots = ({ open, busy = [], minutes, fromMin = 0, step = SLOT_STEP_MINUTES }) => {
  const starts = [];
  for (const range of open) {
    let start = Math.ceil(Math.max(range.start, fromMin) / step) * step;
    while (start + minutes <= range.end) {
      const slot = { start, end: start + minutes };
      if (!busy.some((item) => overlapsRange(slot, item))) starts.push(start);
      start += step;
    }
  }
  return starts;
};

/** Resumen de un horario para la bitácora: "1 08:00-18:00; 6 08:00-12:00". */
export const hoursSummary = (hours) =>
  [...hours]
    .sort((a, b) => a.weekday - b.weekday || toMinutes(a.open) - toMinutes(b.open))
    .map((range) => `${range.weekday} ${range.open}-${range.close}`)
    .join("; ") || null;

/** Motivo de un cierre o ausencia: de 3 a 120 caracteres sin contar los espacios de los extremos. */
export const isValidReason = (reason) => {
  const length = String(reason ?? "").trim().length;
  return length >= REASON_MIN && length <= REASON_MAX;
};
