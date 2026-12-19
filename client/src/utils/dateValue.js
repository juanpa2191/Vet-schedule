// Conversión entre lo que viaja al servidor y lo que usan los selectores de fecha (DEC-009):
// - Fecha sin hora: texto "AAAA-MM-DD", sin zona horaria (una fecha de un documento no cambia de día).
// - Fecha y hora: ISO en UTC ("2026-09-30T21:28:00.000Z"); el selector muestra la hora local.
import { format, isValid, parseISO } from 'date-fns';

/** "2026-09-30" → Date local de ese día (sin desfase de zona). Vacío o inválido → null. */
export const parseDateOnly = (value) => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return isValid(date) ? date : null;
};

/** Date → "2026-09-30". Fecha incompleta o inválida → null. */
export const toDateOnly = (date) => (date && isValid(date) ? format(date, 'yyyy-MM-dd') : null);

/** ISO del servidor → Date. Vacío o inválido → null. */
export const parseDateTime = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : parseISO(String(value));
  return isValid(date) ? date : null;
};

/** Date → ISO en UTC para el servidor. Inválido → null. */
export const toIsoDateTime = (date) => (date && isValid(date) ? date.toISOString() : null);
