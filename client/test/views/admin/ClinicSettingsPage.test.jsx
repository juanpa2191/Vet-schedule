import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ getClinicSettingsAPI: vi.fn(), saveClinicSettingsAPI: vi.fn() }));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));

vi.mock('api/requests/clinicSettingsApi', () => api);
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: ClinicSettingsPage } = await import('views/admin/clinicSettings/ClinicSettingsPage');

const CLINIC = {
  cliId: '00000000-0000-7000-8000-0000000000c1',
  name: 'Clínica Patitas',
  taxId: '900123456-8',
  address: 'Calle 10 # 20-30',
  city: 'Medellín',
  phone: '6044445555',
  email: null,
  timezone: 'America/Bogota',
  inventoryExpiryDays: 60,
  updatedAt: null,
  updatedByName: null
};

describe('ClinicSettingsPage (ADR-0005)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getClinicSettingsAPI.mockResolvedValue({ data: CLINIC });
  });

  it('sin permiso de edición muestra los datos sin poder cambiarlos', async () => {
    permissions.allowed = new Set(['admin.clinicSettings.view']);
    renderWithProviders(<ClinicSettingsPage />);
    expect(await screen.findByDisplayValue('Clínica Patitas')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).not.toBeInTheDocument();
  });

  it('con permiso guarda lo que se cambió', async () => {
    permissions.allowed = new Set(['admin.clinicSettings.view', 'admin.clinicSettings.edit']);
    api.saveClinicSettingsAPI.mockResolvedValue({ data: { message: 'Datos de la clínica actualizados.' } });
    renderWithProviders(<ClinicSettingsPage />);
    const city = await screen.findByDisplayValue('Medellín');
    await userEvent.clear(city);
    await userEvent.type(city, 'Envigado');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.saveClinicSettingsAPI).toHaveBeenCalled());
    expect(api.saveClinicSettingsAPI.mock.calls[0][0]).toMatchObject({
      city: 'Envigado',
      taxId: '900123456-8',
      email: '',
      inventoryExpiryDays: 60
    });
  });

  it('cambia los días de aviso de vencimiento del inventario (ADR-0016)', async () => {
    permissions.allowed = new Set(['admin.clinicSettings.view', 'admin.clinicSettings.edit']);
    api.saveClinicSettingsAPI.mockResolvedValue({ data: { message: 'Datos de la clínica actualizados.' } });
    renderWithProviders(<ClinicSettingsPage />);
    const days = await screen.findByRole('textbox', { name: /Días de aviso de vencimiento/ });
    await userEvent.clear(days);
    await userEvent.type(days, '400');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Escribe un número de 1 a 365.')).toBeInTheDocument();
    await userEvent.clear(days);
    await userEvent.type(days, '90');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.saveClinicSettingsAPI).toHaveBeenCalled());
    expect(api.saveClinicSettingsAPI.mock.calls[0][0].inventoryExpiryDays).toBe(90);
  });

  it('si falla la carga ofrece reintentar', async () => {
    permissions.allowed = new Set(['admin.clinicSettings.view']);
    api.getClinicSettingsAPI.mockRejectedValueOnce(new Error('caída'));
    renderWithProviders(<ClinicSettingsPage />);
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
