import { describe, expect, it, vi } from 'vitest';

vi.mock('api/requests/petsApi', () => ({ paginationPetsAPI: vi.fn() }));
const { appointmentColor, currentWeekRange, endFrom, minutesBetween, ownFirst, rangeFromCalendar, waitDuration, waitText } = await import(
  'views/clinical/appointments/appointmentTerms'
);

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

describe('sala de espera: textos (ADR-0022)', () => {
  it('la espera se dice en minutos y horas', () => {
    expect(waitText(0)).toBe('Recién llegó');
    expect(waitText(12)).toBe('Espera 12 min');
    expect(waitDuration(60)).toBe('1 h');
    expect(waitDuration(65)).toBe('1 h 5 min');
    expect(waitDuration(0)).toBe('menos de un minuto');
  });

  it('una cita urgente en sala resalta en el calendario; los demás estados conservan su color', () => {
    expect(appointmentColor({ state: 'ARRIVED', urgent: true })).toBe('error');
    expect(appointmentColor({ state: 'ARRIVED', urgent: false })).toBe('warning');
    expect(appointmentColor({ state: 'CONFIRMED', urgent: true })).toBe('primary');
  });

  it('cada veterinario ve primero los suyos, sin cambiar el orden del resto', () => {
    const items = [
      { aptId: 1, vetId: 'a' },
      { aptId: 2, vetId: 'b' },
      { aptId: 3, vetId: 'a' },
      { aptId: 4, vetId: 'b' }
    ];
    expect(ownFirst(items, 'b').map((apt) => apt.aptId)).toEqual([2, 4, 1, 3]);
    expect(ownFirst(items, null)).toBe(items);
  });
});
