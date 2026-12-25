import { describe, expect, it } from 'vitest';
import { dayProblem, hoursFromWeek, rangesText, weekFromHours, weekProblem } from 'views/clinical/schedules/schedulesTerms';

describe('schedulesTerms (ADR-0019)', () => {
  it('pasa del horario del servidor a la semana del editor y de vuelta, con la fila de festivos', () => {
    const hours = [
      { weekday: 1, open: '08:00', close: '12:00' },
      { weekday: 1, open: '14:00', close: '18:00' },
      { weekday: 8, open: '09:00', close: '12:00' }
    ];
    const week = weekFromHours(hours);
    expect(week[1]).toHaveLength(2);
    expect(week[7]).toEqual([]);
    expect(week[8]).toEqual([{ open: '09:00', close: '12:00' }]);
    expect(hoursFromWeek(week)).toEqual(hours);
  });

  it('señala horas incompletas, apertura después del cierre y tramos que se cruzan', () => {
    expect(dayProblem(1, [{ open: '08:00', close: '' }])).toBe('Lunes: escribe la hora de apertura y la de cierre.');
    expect(dayProblem(2, [{ open: '18:00', close: '08:00' }])).toBe('Martes: la apertura debe ser antes del cierre.');
    expect(dayProblem(3, [{ open: '08:00', close: '12:00' }, { open: '11:00', close: '14:00' }])).toBe('Miércoles: los tramos se cruzan.');
    expect(dayProblem(4, [{ open: '08:00', close: '12:00' }, { open: '12:00', close: '14:00' }])).toBeNull();
  });

  it('la clínica necesita al menos un tramo de lunes a domingo; los festivos solos no cuentan', () => {
    expect(weekProblem(weekFromHours([{ weekday: 8, open: '08:00', close: '12:00' }]), { requireOne: true })).toBe(
      'Agrega al menos un tramo de atención de lunes a domingo.'
    );
    expect(weekProblem(weekFromHours([]))).toBeNull();
  });

  it('describe los tramos de un día en palabras', () => {
    expect(rangesText([])).toBe('Cerrado');
    expect(rangesText([{ open: '08:00', close: '12:00' }, { open: '14:00', close: '18:00' }])).toBe('8:00 a 12:00 y 14:00 a 18:00');
  });
});
