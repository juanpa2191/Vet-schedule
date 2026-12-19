// NIT colombiano: dígito de verificación de la DIAN. Lo usan la clínica (ADR-0005) y el propietario
// con documento NIT (ADR-0007).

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
