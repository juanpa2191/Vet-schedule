// Textos y reglas de forma del horario de atención (ADR-0019). La validación que manda es la del
// servidor; aquí solo se evita mandar un tramo que se ve mal a simple vista.
export const HOLIDAY_WEEKDAY = 8;
export const MAX_RANGES_PER_DAY = 4;
export const WEEKDAY_LABELS = Object.freeze({
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
  8: 'Festivos'
});
export const WEEKDAYS = Object.freeze([1, 2, 3, 4, 5, 6, 7, HOLIDAY_WEEKDAY]);
export const REASON_MIN = 3;
export const REASON_MAX = 120;

/** [{ weekday, open, close }] → { 1: [{ open, close }], …, 8: [] }. */
export const weekFromHours = (hours = []) => {
  const week = Object.fromEntries(WEEKDAYS.map((weekday) => [weekday, []]));
  for (const range of hours) week[range.weekday]?.push({ open: range.open, close: range.close });
  return week;
};

/** { 1: [{ open, close }], … } → [{ weekday, open, close }] en orden. */
export const hoursFromWeek = (week) =>
  WEEKDAYS.flatMap((weekday) => (week[weekday] ?? []).map((range) => ({ weekday, open: range.open, close: range.close })));

const minutesOf = (hhmm) => {
  if (!/^\d{2}:\d{2}$/.test(hhmm ?? '')) return null;
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
};

/** Primer problema visible de un día, o null: horas completas, apertura antes del cierre, sin cruces. */
export const dayProblem = (weekday, ranges) => {
  const label = WEEKDAY_LABELS[weekday];
  const parsed = ranges.map((range) => ({ open: minutesOf(range.open), close: minutesOf(range.close) }));
  if (parsed.some((range) => range.open === null || range.close === null)) return `${label}: escribe la hora de apertura y la de cierre.`;
  if (parsed.some((range) => range.open >= range.close)) return `${label}: la apertura debe ser antes del cierre.`;
  const sorted = [...parsed].sort((a, b) => a.open - b.open);
  if (sorted.some((range, index) => index > 0 && range.open < sorted[index - 1].close)) return `${label}: los tramos se cruzan.`;
  return null;
};

/** Primer problema de la semana, o null. `requireOne` exige al menos un tramo de lunes a domingo. */
export const weekProblem = (week, { requireOne = false } = {}) => {
  for (const weekday of WEEKDAYS) {
    const problem = dayProblem(weekday, week[weekday] ?? []);
    if (problem) return problem;
  }
  if (requireOne && WEEKDAYS.every((weekday) => weekday === HOLIDAY_WEEKDAY || !(week[weekday] ?? []).length)) {
    return 'Agrega al menos un tramo de atención de lunes a domingo.';
  }
  return null;
};

/** "8:00 a 12:00 y 14:00 a 18:00", o "Cerrado". */
export const rangesText = (ranges = []) => {
  if (!ranges.length) return 'Cerrado';
  const parts = ranges.map((range) => `${range.open.replace(/^0/, '')} a ${range.close.replace(/^0/, '')}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0];
};

/** Texto de un cierre: día completo o tramo. */
export const closureText = (closure) => (closure.open ? `De ${closure.open} a ${closure.close}` : 'Todo el día');
