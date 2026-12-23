import { describe, expect, it } from 'vitest';
import { fQuantity, isPositiveQuantity, lotName, quantityRules, quantityText } from 'views/inventory/inventoryTerms';

describe('inventoryTerms (ADR-0016, DEC-024)', () => {
  it('muestra las cantidades sin ceros de sobra y con coma decimal', () => {
    expect(fQuantity('2.50')).toBe('2,5');
    expect(fQuantity('3.00')).toBe('3');
    expect(fQuantity('-1.25')).toBe('-1,25');
    expect(fQuantity(null)).toBe('');
  });

  it('sabe si una cantidad en texto es mayor que cero sin pasar por Number', () => {
    expect(isPositiveQuantity('0.00')).toBe(false);
    expect(isPositiveQuantity('0.01')).toBe(true);
    expect(isPositiveQuantity('-2.00')).toBe(false);
    expect(isPositiveQuantity(undefined)).toBe(false);
  });

  it('valida lo escrito: mayor que cero y hasta dos decimales, con punto o coma', () => {
    const { validate } = quantityRules();
    expect(validate('1,5')).toBe(true);
    expect(validate('10')).toBe(true);
    expect(validate('0')).toMatch(/mayor que cero/);
    expect(validate('1.234')).toMatch(/dos decimales/);
    expect(validate('abc')).toMatch(/mayor que cero/);
    expect(quantityText(' 1,5 ')).toBe('1.5');
  });

  it('nombra el lote por defecto como "Sin lote"', () => {
    expect(lotName({ isDefault: true, number: null })).toBe('Sin lote');
    expect(lotName({ isDefault: false, number: 'A1' })).toBe('Lote A1');
  });
});
