// Comparación de textos sin tildes ni mayúsculas (DESIGN_SYSTEM: los selectores filtran así).

/** "Cédula" → "cedula". */
export const normalizeText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** ¿`text` contiene `query`, sin distinguir tildes ni mayúsculas? */
export const includesText = (text, query) => normalizeText(text).includes(normalizeText(query));
