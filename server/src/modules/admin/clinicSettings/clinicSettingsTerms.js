// Reglas puras de los datos de la clínica, sin BD (ADR-0005).

const NIT_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

/** Dígito de verificación de un NIT colombiano (módulo 11 con los pesos de la DIAN). */
export const nitCheckDigit = (number) => {
  const digits = String(number).split("").reverse();
  const sum = digits.reduce((total, digit, index) => total + Number(digit) * NIT_WEIGHTS[index], 0);
  const remainder = sum % 11;
  return remainder > 1 ? 11 - remainder : remainder;
};

/** "900123456-8": número de 6 a 15 dígitos, guion y dígito de verificación correcto. */
export const isValidNit = (value) => {
  const match = /^(\d{6,15})-(\d)$/.exec(String(value ?? "").trim());
  return Boolean(match) && nitCheckDigit(match[1]) === Number(match[2]);
};

const TIMEZONES = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);

/** Zona horaria IANA conocida por el servidor (America/Bogota, UTC…). */
export const isValidTimezone = (value) => TIMEZONES.has(String(value ?? ""));

/** Teléfono: dígitos, espacios, +, paréntesis y guiones; al menos 7 dígitos. */
export const isValidPhone = (value) => {
  const text = String(value ?? "").trim();
  return /^[+\d\s()-]{7,30}$/.test(text) && (text.match(/\d/g) ?? []).length >= 7;
};
