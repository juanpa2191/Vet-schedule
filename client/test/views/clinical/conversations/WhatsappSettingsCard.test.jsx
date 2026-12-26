// Sección WhatsApp de Datos de la clínica (ADR-0023, decisión 8): estado, conectar con el simulado y
// desconectar con confirmación; sin el permiso de conectar, solo se ve el estado.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const api = vi.hoisted(() => ({
  getWhatsappAccountAPI: vi.fn(),
  connectWhatsappAccountAPI: vi.fn(),
  disconnectWhatsappAccountAPI: vi.fn()
}));
vi.mock('api/requests/conversationsApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: WhatsappSettingsCard } = await import('views/clinical/conversations/components/WhatsappSettingsCard');

const DISCONNECTED = {
  connected: false,
  state: 'DISCONNECTED',
  provider: null,
  simulated: false,
  displayPhone: null,
  connectedAt: null,
  providers: [{ value: 'SIMULATED', label: 'Simulado' }]
};
const ACTIVE = {
  ...DISCONNECTED,
  connected: true,
  state: 'ACTIVE',
  provider: 'SIMULATED',
  simulated: true,
  displayPhone: '+573001234567',
  connectedAt: '2026-12-26T14:00:00Z'
};

const setup = (props) =>
  render(
    <AppProviders>
      <ConfirmProvider>
        <WhatsappSettingsCard {...props} />
      </ConfirmProvider>
    </AppProviders>
  );

describe('WhatsappSettingsCard (ADR-0023)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('conecta el número con el proveedor simulado', async () => {
    api.getWhatsappAccountAPI.mockResolvedValueOnce({ data: DISCONNECTED }).mockResolvedValue({ data: ACTIVE });
    api.connectWhatsappAccountAPI.mockResolvedValue({ data: { message: 'WhatsApp conectado.' } });
    setup({ canManage: true });
    expect(await screen.findByText('Sin conectar')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: /Número de WhatsApp de la clínica/ }), ' 3001234567 ');
    await userEvent.click(screen.getByRole('button', { name: 'Conectar' }));
    await waitFor(() => expect(api.connectWhatsappAccountAPI).toHaveBeenCalledWith({ displayPhone: '3001234567' }));
    expect(await screen.findByText('Conectado')).toBeInTheDocument();
    expect(screen.getByText('+573001234567')).toBeInTheDocument();
    expect(screen.getByText('Simulado')).toBeInTheDocument();
  });

  it('desconecta solo después de confirmar', async () => {
    api.getWhatsappAccountAPI.mockResolvedValueOnce({ data: ACTIVE }).mockResolvedValue({ data: DISCONNECTED });
    api.disconnectWhatsappAccountAPI.mockResolvedValue({ data: { message: 'WhatsApp desconectado.' } });
    setup({ canManage: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Desconectar' }));
    const dialog = await screen.findByRole('dialog', { name: '¿Desconectar WhatsApp?' });
    expect(
      within(dialog).getByText('Al desconectar, la clínica deja de recibir y enviar WhatsApp. Las conversaciones se conservan.')
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Desconectar' }));
    await waitFor(() => expect(api.disconnectWhatsappAccountAPI).toHaveBeenCalled());
    expect(await screen.findByText('Sin conectar')).toBeInTheDocument();
  });

  it('sin el permiso de conectar solo muestra el estado', async () => {
    api.getWhatsappAccountAPI.mockResolvedValue({ data: ACTIVE });
    setup({ canManage: false });
    expect(await screen.findByText('Conectado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desconectar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Conectar' })).not.toBeInTheDocument();
  });
});
