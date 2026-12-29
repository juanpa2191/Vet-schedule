import { describe, expect, it } from 'vitest';
import { parseDateOnly, parseDateTime, toDateOnly, toIsoDateTime } from 'utils/dateValue';

describe('dateValue (DEC-009)', () => {
  it('fecha sin hora: ida y vuelta sin cambiar de día', () => {
    const date = parseDateOnly('2026-09-30');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(8);
    expect(date.getDate()).toBe(30);
    expect(toDateOnly(date)).toBe('2026-09-30');
  });

  it('vacío o inválido → null', () => {
    expect(parseDateOnly('')).toBeNull();
    expect(parseDateOnly('30/09/2026')).toBeNull();
    expect(toDateOnly(new Date('x'))).toBeNull();
    expect(parseDateTime('no-es-fecha')).toBeNull();
  });

  it('una fecha que no existe o con el año a medio escribir → null', () => {
    expect(parseDateOnly('2026-02-31')).toBeNull();
    const typing = new Date(2026, 0, 15);
    typing.setFullYear(202);
    expect(toDateOnly(typing)).toBeNull();
  });

  it('fecha y hora viajan en ISO UTC', () => {
    const iso = '2026-09-30T21:28:00.000Z';
    expect(toIsoDateTime(parseDateTime(iso))).toBe(iso);
  });
});
