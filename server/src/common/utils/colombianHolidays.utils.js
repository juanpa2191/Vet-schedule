// Festivos de Colombia (ADR-0019, decisión 3), calculados con sus reglas fijas, sin tabla: los de fecha
// fija; los que la Ley 51 de 1983 traslada al lunes siguiente cuando no caen en lunes; y los que dependen
// de la Pascua (Jueves y Viernes Santo sin traslado; Ascensión, Corpus Christi y Sagrado Corazón, ya en
// lunes). Las fechas van como "AAAA-MM-DD" en calendario civil, sin zona horaria.

const pad = (value) => String(value).padStart(2, "0");
const iso = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const utc = (year, month, day) => new Date(Date.UTC(year, month - 1, day));
const plusDays = (date, days) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

/** Domingo de Pascua (algoritmo gregoriano anónimo de Meeus/Jones/Butcher). */
export const easterSunday = (year) => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(year, month, day);
};

/** El lunes siguiente si la fecha no es lunes (Ley 51 de 1983, "Ley Emiliani"). */
const nextMonday = (date) => {
  const weekday = date.getUTCDay(); // 0 = domingo, 1 = lunes
  return weekday === 1 ? date : plusDays(date, (8 - weekday) % 7);
};

const FIXED = Object.freeze([
  [1, 1, "Año Nuevo"],
  [5, 1, "Día del Trabajo"],
  [7, 20, "Día de la Independencia"],
  [8, 7, "Batalla de Boyacá"],
  [12, 8, "Inmaculada Concepción"],
  [12, 25, "Navidad"],
]);

const MOVED_TO_MONDAY = Object.freeze([
  [1, 6, "Reyes Magos"],
  [3, 19, "San José"],
  [6, 29, "San Pedro y San Pablo"],
  [8, 15, "Asunción de la Virgen"],
  [10, 12, "Día de la Raza"],
  [11, 1, "Todos los Santos"],
  [11, 11, "Independencia de Cartagena"],
]);

/** Días desde el domingo de Pascua; los que ya caen en lunes no se trasladan. */
const FROM_EASTER = Object.freeze([
  [-3, "Jueves Santo"],
  [-2, "Viernes Santo"],
  [43, "Ascensión del Señor"],
  [64, "Corpus Christi"],
  [71, "Sagrado Corazón de Jesús"],
]);

const cache = new Map();

/** Los 18 festivos del año, en orden de fecha: [{ date: "AAAA-MM-DD", name }]. */
export const colombianHolidays = (year) => {
  if (!cache.has(year)) {
    const easter = easterSunday(year);
    const list = [
      ...FIXED.map(([month, day, name]) => ({ date: iso(utc(year, month, day)), name })),
      ...MOVED_TO_MONDAY.map(([month, day, name]) => ({ date: iso(nextMonday(utc(year, month, day))), name })),
      ...FROM_EASTER.map(([days, name]) => ({ date: iso(plusDays(easter, days)), name })),
    ].sort((x, y) => x.date.localeCompare(y.date));
    cache.set(year, Object.freeze(list.map((holiday) => Object.freeze(holiday))));
  }
  return cache.get(year);
};

/** El festivo de esa fecha ("AAAA-MM-DD"), o null. */
export const colombianHolidayOn = (dateOnly) => {
  const year = Number(String(dateOnly).slice(0, 4));
  if (!Number.isInteger(year)) return null;
  return colombianHolidays(year).find((holiday) => holiday.date === dateOnly) ?? null;
};

export const isColombianHoliday = (dateOnly) => colombianHolidayOn(dateOnly) !== null;
