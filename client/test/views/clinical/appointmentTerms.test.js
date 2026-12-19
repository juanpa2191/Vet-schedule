import { describe, expect, it, vi } from 'vitest';

vi.mock('api/requests/petsApi', () => ({ paginationPetsAPI: vi.fn() }));
const { currentWeekRange, endFrom, minutesBetween, rangeFromCalendar } = await import('views/clinical/appointments/appointmentTerms');

describe('agenda: textos y rangos (ADR-0013)', () => {
  it('el rango de la semana y del mes incluye el último día entero', () => {
    const week = rangeFromCalendar([new Date(2027, 0, 4), new Date(2027, 0, 5), new Date(2027, 0, 10)]);
    expect(new Date(week.from)).toEqual(new Date(2027, 0, 4));
    expect(new Date(week.to)).toEqual(new Date(2027, 0, 11));
    const month = rangeFromCalendar({ start: new Date(2026, 11, 28, 0, 0), end: new Date(2027, 1, 7, 23, 59) });
    expect(new Date(month.to)).toEqual(new Date(2027, 1, 8));
  });

  it('la primera carga cubre la semana actual con margen', () => {
    const { from, to } = currentWeekRange(new Date(2027, 0, 6, 15));
    expect(new Date(from) <= new Date(2027, 0, 4)).toBe(true);
    expect(new Date(to) >= new Date(2027, 0, 11)).toBe(true);
  });

  it('duración en minutos ida y vuelta', () => {
    const end = endFrom('2027-01-10T15:00:00.000Z', 45);
    expect(end).toBe('2027-01-10T15:45:00.000Z');
    expect(minutesBetween('2027-01-10T15:00:00.000Z', end)).toBe(45);
  });
});
