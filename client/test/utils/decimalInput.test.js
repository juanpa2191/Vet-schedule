import { describe, expect, it } from 'vitest';
import { decimalInputText, parseDecimalInput, sanitizeDecimalTyping } from 'utils/decimalInput';

describe('parseDecimalInput (DEC-024: el formulario guarda texto canónico)', () => {
  it('convierte el formato local al texto que recibe el servidor', () => {
    expect(parseDecimalInput('1.234,5')).toBe('1234.50');
    expect(parseDecimalInput('1234')).toBe('1234.00');
    expect(parseDecimalInput('0,07')).toBe('0.07');
    expect(parseDecimalInput('007')).toBe('7.00');
  });

  it('vacío → "" ; inválido o con decimales de más → null', () => {
    expect(parseDecimalInput('')).toBe('');
    expect(parseDecimalInput('12,345')).toBeNull();
    expect(parseDecimalInput('1,2,3')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
  });

  it('el signo negativo solo si se permite', () => {
    expect(parseDecimalInput('-5')).toBeNull();
    expect(parseDecimalInput('-5', { allowNegative: true })).toBe('-5.00');
    expect(parseDecimalInput('-0', { allowNegative: true })).toBe('0.00');
  });

  it('escala 0 para enteros', () => {
    expect(parseDecimalInput('1.500', { scale: 0 })).toBe('1500');
  });

  it('muestra el texto canónico con coma al editar y filtra lo que no es número', () => {
    expect(decimalInputText('1234.50')).toBe('1234,50');
    expect(sanitizeDecimalTyping('$ 1.2a3,4')).toBe('1.23,4');
  });
});
