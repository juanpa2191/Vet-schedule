// Fechas sin hora ("AAAA-MM-DD") del dominio: nacimiento, fallecimiento, aceptación (DEC-009). La BD
// las guarda como DATE; Prisma las entrega como Date a medianoche UTC. "Hoy" es la fecha de la
// clínica en su zona horaria, calculada en el servidor (DOMAIN_STANDARD, "Fechas").

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-02-30" no es una fecha: la fecha armada debe dar el mismo día. */
export const isDateOnly = (value) => {
  const match = DATE_ONLY.exec(String(value ?? ""));
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
};

/** "AAAA-MM-DD" → Date a medianoche UTC (lo que Prisma espera en una columna DATE). */
export const dateOnlyToDate = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

/** Date de una columna DATE → "AAAA-MM-DD". */
export const toDateOnly = (date) => (date ? date.toISOString().slice(0, 10) : null);

/** Fecha de hoy en una zona horaria IANA ("America/Bogota") → "AAAA-MM-DD". */
export const todayInTimezone = (timezone, now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: timezone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** "AAAA-MM-DD" más `days` días (negativo resta) → "AAAA-MM-DD", en calendario UTC, sin horas de por medio. */
export const addDaysToDateOnly = (value, days) => {
  const date = dateOnlyToDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateOnly(date);
};
