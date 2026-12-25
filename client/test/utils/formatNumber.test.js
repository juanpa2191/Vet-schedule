import { describe, expect, it } from 'vitest';
import { fMoneyText, fNumber, fPercentText, fTerm, fFileSize } from 'utils/formatNumber';

describe('fMoneyText (DEC-024)', () => {
  it('formatea con miles, coma decimal y dos decimales', () => {
    expect(fMoneyText('1234567.5')).toBe('$ 1.234.567,50');
    expect(fMoneyText('0')).toBe('$ 0,00');
    expect(fMoneyText('1234.5', { symbol: false })).toBe('1.234,50');
  });

  it('redondea medio hacia arriba sobre los dígitos, sin perder precisión', () => {
    expect(fMoneyText('2.345')).toBe('$ 2,35');
    expect(fMoneyText('2.344')).toBe('$ 2,34');
    expect(fMoneyText('999999999999999999.995')).toBe('$ 1.000.000.000.000.000.000,00');
    expect(fMoneyText('-1.005')).toBe('-$ 1,01');
  });

  it('un cero negativo se muestra sin signo', () => {
    expect(fMoneyText('-0.001')).toBe('$ 0,00');
  });

  it('vacío o inválido → texto vacío', () => {
    expect(fMoneyText('')).toBe('');
    expect(fMoneyText(null)).toBe('');
    expect(fMoneyText('abc')).toBe('');
    expect(fMoneyText('1,5')).toBe('');
  });
});

describe('fPercentText', () => {
  it('quita los ceros de sobra', () => {
    expect(fPercentText('12.50')).toBe('12,5 %');
    expect(fPercentText('100')).toBe('100 %');
    expect(fPercentText('0.125')).toBe('0,13 %');
  });
});

describe('fNumber y fTerm', () => {
  it('enteros con separador de miles', () => {
    expect(fNumber(1234567)).toBe('1.234.567');
    expect(fNumber('-1000')).toBe('-1.000');
  });

  it('plazo con su unidad, en singular y plural', () => {
    expect(fTerm(6, 'month')).toBe('6 meses');
    expect(fTerm(1, 'day')).toBe('1 día');
    expect(fTerm(180, 'day')).toBe('180 días');
    expect(fTerm(5, 'siglo')).toBe('');
  });
});

describe('fFileSize', () => {
  it('bytes, KB, MB y GB con un decimal y coma', () => {
    expect(fFileSize(0)).toBe('0 B');
    expect(fFileSize(512)).toBe('512 B');
    expect(fFileSize(2048)).toBe('2 KB');
    expect(fFileSize(1572864)).toBe('1,5 MB');
    expect(fFileSize(10 * 1024 * 1024)).toBe('10 MB');
    expect(fFileSize(3.25 * 1024 ** 3)).toBe('3,3 GB');
  });

  it('vacío o inválido → ""', () => {
    expect(fFileSize(null)).toBe('');
    expect(fFileSize('')).toBe('');
    expect(fFileSize(-1)).toBe('');
    expect(fFileSize('abc')).toBe('');
  });
});
