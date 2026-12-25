// Configuración de recordatorios (ADR-0018): guardar sin credenciales las conserva; la prueba usa el
// canal activo; el aviso pide probar antes de activar.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ getReminderSettingsAPI: vi.fn(), saveReminderSettingsAPI: vi.fn(), sendTestReminderAPI: vi.fn() }));
vi.mock('api/requests/remindersApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (err, fallback) => err?.response?.data?.message ?? fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const toast = await import('services/ToastService');
const { default: ReminderSettingsCard } = await import('views/clinical/reminders/components/ReminderSettingsCard');

const SETTINGS = {
  enabled: false,
  emailEnabled: false,
  whatsappEnabled: true,
  preferredChannel: 'WHATSAPP',
  appointmentHours: 24,
  vaccineDays: 7,
  windowStart: '08:00',
  windowEnd: '20:00',
  provider: 'SIMULATED',
  providers: [{ value: 'SIMULATED', label: 'Envío simulado (pruebas)' }],
  hasCredentials: false,
  testedAt: null,
  clinicEmail: null,
  clinicPhone: '604 111 2233'
};

describe('ReminderSettingsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getReminderSettingsAPI.mockResolvedValue({ data: SETTINGS });
    api.saveReminderSettingsAPI.mockResolvedValue({ data: { message: 'Configuración de recordatorios guardada.' } });
    api.sendTestReminderAPI.mockResolvedValue({ data: { ok: true, message: 'Prueba enviada a 604 111 2233. Ya puedes activar los recordatorios.' } });
  });

  it('pide probar antes de activar y prueba por WhatsApp al teléfono de la clínica', async () => {
    renderWithProviders(<ReminderSettingsCard />);
    expect(await screen.findByText(/haz una prueba de envío antes de activar/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Probar WhatsApp (604 111 2233)' }));
    await waitFor(() => expect(api.sendTestReminderAPI).toHaveBeenCalledWith('WHATSAPP'));
    expect(toast.showSuccess).toHaveBeenCalledWith('Prueba enviada a 604 111 2233. Ya puedes activar los recordatorios.');
  });

  it('guardar sin escribir credenciales no las manda (se conservan) y manda el canal preferido activo', async () => {
    renderWithProviders(<ReminderSettingsCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar recordatorios' }));
    await waitFor(() => expect(api.saveReminderSettingsAPI).toHaveBeenCalled());
    const params = api.saveReminderSettingsAPI.mock.calls[0][0];
    expect(params).toEqual({
      enabled: false,
      emailEnabled: false,
      whatsappEnabled: true,
      preferredChannel: 'WHATSAPP',
      appointmentHours: 24,
      vaccineDays: 7,
      windowStart: '08:00',
      windowEnd: '20:00'
    });
  });
});
