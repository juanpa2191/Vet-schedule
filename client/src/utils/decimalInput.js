// Captura de importes y porcentajes (DEC-024): el usuario escribe con el formato local ("1.234,5")
// y el formulario guarda el TEXTO canónico que recibe el servidor ("1234.50"). Nunca un Number.

/**
 * Convierte lo que escribe el usuario en texto canónico con `scale` decimales.
 * "1.234,5" → "1234.50" · "" → "" · texto que no es número o con más decimales → null (inválido).
 */
export const parseDecimalInput = (typed, { scale = 2, allowNegative = false } = {}) => {
  const raw = String(typed ?? '').trim();
  if (raw === '') return '';
  const negative = raw.startsWith('-');
  if (negative && !allowNegative) return null;
  const unsigned = (negative ? raw.slice(1) : raw).replaceAll('.', '').replace(',', '.');
  const match = /^(\d+)(?:\.(\d*))?$/.exec(unsigned);
  if (!match) return null;
  const [, intPart, fracPart = ''] = match;
  if (fracPart.length > scale) return null;
  const int = intPart.replace(/^0+(?=\d)/, '');
  const text = scale > 0 ? `${int}.${fracPart.padEnd(scale, '0')}` : int;
  return negative && /[1-9]/.test(text) ? `-${text}` : text;
};

/** Texto canónico a lo que se muestra mientras se edita: "1234.50" → "1234,50". */
export const decimalInputText = (canonical) => (canonical === null || canonical === undefined ? '' : String(canonical).replace('.', ','));

/** Solo deja escribir dígitos, coma, punto y el signo. */
export const sanitizeDecimalTyping = (typed) => String(typed ?? '').replace(/[^\d.,-]/g, '');
