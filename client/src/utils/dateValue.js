// Conversión entre lo que guarda un formulario y lo que usan los calendarios (DEC-009):
// - fecha sin hora: "AAAA-MM-DD" ↔ Date local a medianoche (sin desfase de zona);
// - fecha y hora: ISO en UTC ↔ Date.

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

const isValidDate = (date) => date instanceof Date && !Number.isNaN(date.getTime());

// Mientras se escribe el año, el calendario entrega fechas como el año 2 o el 202: no son fechas
// completas todavía.
const MIN_YEAR = 1000;
const isCompleteDate = (date) => isValidDate(date) && date.getFullYear() >= MIN_YEAR;

/** "2026-12-02" → Date local; null si está vacío o no es una fecha real. */
export const parseDateOnly = (text) => {
  const match = DATE_ONLY.exec(String(text ?? '').slice(0, 10));
  if (!match) return null;
  const [year, month, day] = match.slice(1).map((part) => Number.parseInt(part, 10));
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
};

/** Date → "AAAA-MM-DD" con la fecha local; null si no es válida o el año está a medio escribir. */
export const toDateOnly = (date) => {
  if (!isCompleteDate(date)) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Hoy como "AAAA-MM-DD" (fecha local). */
export const todayDateOnly = () => toDateOnly(new Date());

/** ISO (UTC) → Date; null si está vacío o no es válido. */
export const parseDateTime = (iso) => {
  if (!iso) return null;
  const date = new Date(iso);
  return isValidDate(date) ? date : null;
};

/** Date → ISO en UTC; null si no es válida o el año está a medio escribir. */
export const toIsoDateTime = (date) => (isCompleteDate(date) ? date.toISOString() : null);
