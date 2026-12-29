import { describe, expect, it } from 'vitest';
import { decimalInputText, parseDecimalInput, sanitizeDecimalTyping } from 'utils/decimalInput';

describe('parseDecimalInput (DEC-024: el formulario guarda texto canónico)', () => {
  it('convierte el formato local al texto que recibe el servidor', () => {
    expect(parseDecimalInput('1.234,5')).toBe('1234.50');
    expect(parseDecimalInput('1234')).toBe('1234.00');
    expect(parseDecimalInput('0,07')).toBe('0.07');
    expect(parseDecimalInput('007')).toBe('7.00');
  });

  it('acepta el punto como decimal cuando no puede ser separador de miles', () => {
    expect(parseDecimalInput('1500.50')).toBe('1500.50');
    expect(parseDecimalInput('1.234')).toBe('1234.00');
    expect(parseDecimalInput('12.34.5')).toBeNull();
  });

  it('sin coma, un punto único es decimal salvo que sea separador de miles', () => {
    expect(parseDecimalInput('1500.50')).toBe('1500.50');
    expect(parseDecimalInput('1500.5')).toBe('1500.50');
    expect(parseDecimalInput('12.5')).toBe('12.50');
    expect(parseDecimalInput('0.75')).toBe('0.75');
    expect(parseDecimalInput('0.750')).toBeNull();
    expect(parseDecimalInput('1.500')).toBe('1500.00');
    expect(parseDecimalInput('1.234.567')).toBe('1234567.00');
    expect(parseDecimalInput('1.234,5')).toBe('1234.50');
  });

  it('con tres decimales (peso) todo punto único es decimal', () => {
    expect(parseDecimalInput('0.750', { scale: 3 })).toBe('0.750');
    expect(parseDecimalInput('12.5', { scale: 3 })).toBe('12.500');
    expect(parseDecimalInput('1.500', { scale: 3 })).toBe('1.500');
    expect(parseDecimalInput('12,5', { scale: 3 })).toBe('12.500');
    expect(parseDecimalInput('1.234,5', { scale: 3 })).toBe('1234.500');
    expect(parseDecimalInput('1.234.567', { scale: 3 })).toBe('1234567.000');
    expect(parseDecimalInput('38.5', { scale: 1 })).toBe('38.5');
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
    expect(decimalInputText('1234.50')).toBe('1234,5');
    expect(sanitizeDecimalTyping('$ 1.2a3,4')).toBe('1.23,4');
  });
});
