// Fechas: el servidor entrega UTC (ISO); se muestran en la hora local del navegador (DEC-009).
import { format, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

const toDate = (value) => (value instanceof Date ? value : parseISO(String(value)));

/** 30 sep 2026 */
export const fDate = (value) => {
  if (!value) return '';
  const date = toDate(value);
  return isValid(date) ? format(date, 'd MMM yyyy', { locale: es }) : '';
};

/** 30 sep 2026 16:28 */
export const fDateTime = (value) => {
  if (!value) return '';
  const date = toDate(value);
  return isValid(date) ? format(date, 'd MMM yyyy HH:mm', { locale: es }) : '';
};

/** Fecha sin hora (AAAA-MM-DD) como texto, sin pasar por la zona local. */
export const fDateOnly = (value) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return fDate(new Date(year, month - 1, day));
};
