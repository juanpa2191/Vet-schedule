import { describe, expect, it } from 'vitest';
import { reminderStatusText } from 'views/clinical/reminders/remindersTerms';

describe('reminderStatusText (ADR-0018)', () => {
  it('dice por dónde salió, cuándo sale, por qué falló o por qué no se envió', () => {
    expect(reminderStatusText({ type: 'APPOINTMENT', state: 'SENT', channel: 'WHATSAPP', sentAt: '2027-01-11T15:00:00Z' })).toMatch(/^Recordatorio de la cita: enviado por WhatsApp el 11 ene 2027/);
    expect(reminderStatusText({ type: 'APPOINTMENT', state: 'PENDING', scheduledAt: '2027-01-11T15:00:00Z' })).toMatch(/^Recordatorio de la cita: sale el 11 ene 2027/);
    expect(reminderStatusText({ type: 'VACCINE_DUE', state: 'FAILED', targetAt: '2027-01-15T00:00:00Z', lastError: 'Rechazo simulado.' })).toBe(
      'Recordatorio de la vacuna del 15 ene 2027: no se pudo enviar (Rechazo simulado.)'
    );
    expect(reminderStatusText({ type: 'APPOINTMENT', state: 'SKIPPED', reason: 'El propietario no autorizó ningún canal que la clínica usa.' })).toBe(
      'Recordatorio de la cita: no se envió. El propietario no autorizó ningún canal que la clínica usa.'
    );
  });
});
