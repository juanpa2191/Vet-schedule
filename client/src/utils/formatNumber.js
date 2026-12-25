// Números en pantalla con el formato local (DESIGN_SYSTEM, "Formatos"; referencia es-CO: punto de
// miles, coma decimal). Importes y porcentajes llegan del servidor como TEXTO y se formatean sobre
// los dígitos, con BigInt: nunca pasan por Number (DEC-024). El redondeo de presentación es medio
// hacia arriba, el mismo del servidor.

const THOUSANDS = '.';
const DECIMAL = ',';
const DECIMAL_TEXT = /^(-)?(\d+)(?:\.(\d+))?$/;

/** Redondea "123.456" a `scale` decimales (medio hacia arriba) y devuelve { negative, int, frac }. */
const roundDecimalText = (text, scale) => {
  const match = DECIMAL_TEXT.exec(String(text).trim());
  if (!match) return null;
  const [, sign, intPart, fracPart = ''] = match;
  const padded = (fracPart + '0'.repeat(scale + 1)).slice(0, scale + 1);
  let scaled = BigInt(intPart + padded.slice(0, scale));
  if (Number(padded[scale]) >= 5) scaled += 1n;
  const digits = scaled.toString().padStart(scale + 1, '0');
  const int = digits.slice(0, digits.length - scale);
  const frac = digits.slice(digits.length - scale);
  const isZero = !/[1-9]/.test(int + frac);
  return { negative: Boolean(sign) && !isZero, int, frac };
};

/** "1234567" → "1.234.567", recorriendo de derecha a izquierda (sin expresiones regulares costosas). */
const groupThousands = (int) => {
  const groups = [];
  for (let end = int.length; end > 0; end -= 3) groups.unshift(int.slice(Math.max(0, end - 3), end));
  return groups.join(THOUSANDS);
};

/** Importe: "1234567.5" → "$ 1.234.567,50". `symbol: false` → "1.234.567,50". Texto inválido → "". */
export const fMoneyText = (text, { symbol = true, decimals = 2 } = {}) => {
  if (text === null || text === undefined || text === '') return '';
  const parts = roundDecimalText(text, decimals);
  if (!parts) return '';
  const body = `${groupThousands(parts.int)}${decimals > 0 ? DECIMAL + parts.frac : ''}`;
  const withSymbol = symbol ? `$ ${body}` : body;
  return parts.negative ? `-${withSymbol}` : withSymbol;
};

/** Porcentaje: "12.50" → "12,5 %" (hasta dos decimales, sin ceros de sobra). */
export const fPercentText = (text, { decimals = 2 } = {}) => {
  if (text === null || text === undefined || text === '') return '';
  const parts = roundDecimalText(text, decimals);
  if (!parts) return '';
  let frac = parts.frac;
  while (frac.endsWith('0')) frac = frac.slice(0, -1);
  const body = `${groupThousands(parts.int)}${frac ? DECIMAL + frac : ''}`;
  return `${parts.negative ? '-' : ''}${body} %`;
};

/** Entero con separador de miles: 1234567 → "1.234.567". Para cantidades, no para dinero. */
export const fNumber = (value) => {
  if (value === null || value === undefined || value === '') return '';
  const parts = roundDecimalText(String(value), 0);
  if (!parts) return '';
  return `${parts.negative ? '-' : ''}${groupThousands(parts.int)}`;
};

const TERM_UNITS = Object.freeze({
  day: ['día', 'días'],
  week: ['semana', 'semanas'],
  month: ['mes', 'meses'],
  year: ['año', 'años']
});

/** Plazo siempre con su unidad: fTerm(6, 'month') → "6 meses"; fTerm(1, 'day') → "1 día". */
export const fTerm = (value, unit) => {
  const names = TERM_UNITS[unit];
  if (value === null || value === undefined || value === '' || !names) return '';
  const amount = fNumber(value);
  return `${amount} ${String(value) === '1' ? names[0] : names[1]}`;
};

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/**
 * Tamaño de un archivo o de un espacio usado, en bytes → "820 KB", "1,5 MB" (base 1024, un decimal
 * sin ",0"). No es dinero: pasa por Number. Vacío o inválido → "".
 */
export const fFileSize = (bytes) => {
  if (bytes === null || bytes === undefined || bytes === '') return '';
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '';
  let unit = 0;
  let amount = value;
  while (amount >= 1024 && unit < SIZE_UNITS.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  if (unit === 0) return `${fNumber(Math.round(amount))} B`;
  const rounded = Math.round(amount * 10) / 10;
  const text = rounded.toFixed(1).replace(/\.0$/, '').replace('.', DECIMAL);
  return `${text} ${SIZE_UNITS[unit]}`;
};
