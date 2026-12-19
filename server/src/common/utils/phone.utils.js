// Teléfonos: fijo de contacto (texto libre con al menos 7 dígitos) y móvil en formato E.164.

/** Teléfono: dígitos, espacios, +, paréntesis y guiones; al menos 7 dígitos. */
export const isValidPhone = (value) => {
  const text = String(value ?? "").trim();
  return /^[+\d\s()-]{7,30}$/.test(text) && (text.match(/\d/g) ?? []).length >= 7;
};

/**
 * Móvil a E.164 (+573001234567): quita espacios, guiones, puntos y paréntesis; un celular colombiano
 * de 10 dígitos que empieza por 3 recibe +57. Devuelve el texto limpio aunque no sea válido.
 */
export const normalizeMobile = (value) => {
  const clean = String(value ?? "").replace(/[\s().-]/g, "");
  return /^3\d{9}$/.test(clean) ? `+57${clean}` : clean;
};

/** E.164: + y de 8 a 15 dígitos, sin empezar por 0. */
export const isValidMobile = (value) => /^\+[1-9]\d{7,14}$/.test(String(value ?? ""));
