import { describe, expect, it } from 'vitest';
import { includesText, normalizeText } from 'utils/text';

describe('normalizeText / includesText', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(normalizeText('  Cédula ')).toBe('cedula');
    expect(includesText('Tarjeta de Identidad', 'IDÉNT')).toBe(true);
    expect(includesText('Pasaporte', 'cédula')).toBe(false);
  });
});
