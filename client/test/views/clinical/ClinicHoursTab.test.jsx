// Horario de la clínica (ADR-0019): aviso mientras sea el horario por defecto y guardar la semana.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const api = vi.hoisted(() => ({
  getClinicHoursAPI: vi.fn(),
  saveClinicHoursAPI: vi.fn(),
  listClosuresAPI: vi.fn(),
  deleteClosureAPI: vi.fn(),
  createClosureAPI: vi.fn()
}));
vi.mock('api/requests/schedulesApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const toast = await import('services/ToastService');
const { default: ClinicHoursTab } = await import('views/clinical/schedules/components/ClinicHoursTab');

const DEFAULT = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, open: '08:00', close: '18:00' })).concat({ weekday: 6, open: '08:00', close: '12:00' });

describe('ClinicHoursTab (ADR-0019)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getClinicHoursAPI.mockResolvedValue({ data: { hours: DEFAULT, reviewedAt: null, timezone: 'America/Bogota' } });
    api.listClosuresAPI.mockResolvedValue({ data: [{ cclId: 'c-1', date: '2027-01-15', open: null, close: null, reason: 'Inventario anual' }] });
    api.saveClinicHoursAPI.mockResolvedValue({ data: { message: 'Horario de la clínica guardado.' } });
  });

  it('avisa que es el horario por defecto, muestra los cierres y guarda la semana con los festivos', async () => {
    renderWithProviders(
      <ConfirmProvider>
        <ClinicHoursTab canEdit />
      </ConfirmProvider>
    );
    expect(await screen.findByText(/horario que el sistema puso por defecto/)).toBeInTheDocument();
    expect(screen.getByText('Inventario anual')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Agregar tramo el festivos' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar horario' }));
    await waitFor(() => expect(api.saveClinicHoursAPI).toHaveBeenCalled());
    expect(api.saveClinicHoursAPI.mock.calls[0][0]).toEqual([...DEFAULT, { weekday: 8, open: '08:00', close: '18:00' }]);
    expect(toast.showSuccess).toHaveBeenCalledWith('Horario de la clínica guardado.');
  });

  it('sin permiso de edición se ve el horario en palabras y sin botones', async () => {
    api.getClinicHoursAPI.mockResolvedValue({ data: { hours: DEFAULT, reviewedAt: '2026-12-25T10:00:00.000Z' } });
    renderWithProviders(
      <ConfirmProvider>
        <ClinicHoursTab canEdit={false} />
      </ConfirmProvider>
    );
    expect(await screen.findAllByText('8:00 a 18:00')).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Guardar horario' })).toBeNull();
    expect(screen.queryByText(/por defecto/)).toBeNull();
  });
});
