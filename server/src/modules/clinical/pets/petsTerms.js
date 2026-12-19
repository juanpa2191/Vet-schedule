// Reglas puras de mascotas, sin BD (ADR-0008): fecha de nacimiento aproximada y edad.

export const PET_SEXES = Object.freeze(["M", "F", "UNKNOWN"]);
export const REPRODUCTIVE_STATUSES = Object.freeze(["INTACT", "NEUTERED", "UNKNOWN"]);
export const MAX_AGE_YEARS = 50;

const parts = (dateOnly) => dateOnly.split("-").map(Number);
const pad = (n) => String(n).padStart(2, "0");
const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * Fecha de nacimiento aproximada a partir de una edad en años y meses (ADR-0008, decisión 4):
 * hoy menos esa edad, con el día ajustado al último del mes si no existe (31 de marzo − 1 mes → 28/29 de febrero).
 */
export const estimateBirthDate = (today, years = 0, months = 0) => {
  const [y, m, d] = parts(today);
  const monthIndex = y * 12 + (m - 1) - (Number(years) * 12 + Number(months));
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
};

/** Edad cumplida en años y meses entre dos fechas "AAAA-MM-DD" (hasta hoy o hasta el fallecimiento). */
export const ageBetween = (birthDate, until) => {
  if (!birthDate || !until || until < birthDate) return null;
  const [by, bm, bd] = parts(birthDate);
  const [uy, um, ud] = parts(until);
  let months = (uy - by) * 12 + (um - bm);
  if (ud < bd) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12 };
};
