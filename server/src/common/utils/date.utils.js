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

const ZONED_FORMATTERS = new Map();
const zonedFormatter = (timezone) => {
  const key = timezone || "UTC";
  if (!ZONED_FORMATTERS.has(key)) {
    ZONED_FORMATTERS.set(
      key,
      new Intl.DateTimeFormat("en-CA", { timeZone: key, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    );
  }
  return ZONED_FORMATTERS.get(key);
};

/**
 * Un instante visto en la hora local de una zona IANA: fecha ("AAAA-MM-DD"), minutos desde la medianoche
 * local y día de la semana ISO (1 = lunes … 7 = domingo). Lo usa el horario de atención (ADR-0019).
 */
export const zonedParts = (instant, timezone) => {
  const parts = Object.fromEntries(zonedFormatter(timezone).formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const weekday = dateOnlyToDate(date).getUTCDay() || 7;
  return { date, minutes: Number(parts.hour) * 60 + Number(parts.minute), weekday };
};

/** Fecha local ("AAAA-MM-DD") y minutos desde la medianoche local en una zona IANA → instante UTC (Date). */
export const zonedToUtc = (dateOnly, minutes, timezone) => {
  const guess = dateOnlyToDate(dateOnly).getTime() + minutes * 60 * 1000;
  // El desfase de la zona en ese momento; una segunda pasada corrige un cambio de hora entre los dos.
  let result = guess;
  for (let i = 0; i < 2; i += 1) {
    const seen = zonedParts(result, timezone);
    const seenAsUtc = dateOnlyToDate(seen.date).getTime() + seen.minutes * 60 * 1000;
    result -= seenAsUtc - guess;
  }
  return new Date(result);
};
