import { describe, expect, it } from 'vitest';
import { changeSide, changeValue } from 'views/clinical/clinicalRecords/clinicalRecordTerms';

describe('historial legible de la historia clínica', () => {
  it('una referencia se lee con el nombre que manda el servidor, nunca con el id', () => {
    const change = { field: 'pet_id', oldValue: null, newValue: '01a29f93-0000-7000-8000-000000000050', kind: 'reference', oldText: null, newText: 'Luna (HC 42)' };
    expect(changeSide(change, 'old')).toBe('—');
    expect(changeSide(change, 'new')).toBe('Luna (HC 42)');
    expect(changeValue('use_id_vet', '01a29f93-0000-7000-8000-000000000002', { kind: 'reference', text: null })).toBe('(no disponible)');
  });

  it('las fechas se formatean según su tipo', () => {
    expect(changeValue('vac_next_dose_date', '2027-02-10', { kind: 'date' })).toBe('10 feb 2027');
    expect(changeValue('clr_attended_at', '2026-12-22T21:06:39.075Z', { kind: 'datetime' })).toMatch(/^22 dic 2026 \d{2}:\d{2}$/);
  });

  it('estados, tipos y texto siguen como antes', () => {
    expect(changeValue('clr_state', 'CLOSED')).toBe('Cerrado');
    expect(changeValue('con_weight_kg', '4.000', { kind: 'text' })).toBe('4.000');
  });
});
