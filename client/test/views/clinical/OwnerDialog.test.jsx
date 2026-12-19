import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ getOwnerAPI: vi.fn(), saveOwnerAPI: vi.fn() }));
const toast = vi.hoisted(() => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));
vi.mock('api/requests/ownersApi', () => api);
vi.mock('services/ToastService', () => toast);

const { default: OwnerDialog } = await import('views/clinical/owners/components/OwnerDialog');
const { consentSummary } = await import('views/clinical/owners/ownerTerms');

const fill = async (dialog) => {
  await userEvent.type(within(dialog).getByRole('textbox', { name: /Número de documento/ }), '1020304050');
  await userEvent.type(within(dialog).getByRole('textbox', { name: /Nombre o razón social/ }), 'Ana Gómez');
  await userEvent.type(within(dialog).getByRole('textbox', { name: /^Móvil/ }), '3001234567');
};

describe('OwnerDialog (ADR-0007)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al crear manda la autorización de datos con sus canales y la clave de idempotencia', async () => {
    api.saveOwnerAPI.mockResolvedValue({ data: { message: 'Propietario creado.' } });
    const ref = createRef();
    const onSaved = vi.fn();
    renderWithProviders(<OwnerDialog ref={ref} onSaved={onSaved} />);
    act(() => ref.current.newItem());
    const dialog = await screen.findByRole('dialog', { name: 'Nuevo propietario' });
    await fill(dialog);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'WhatsApp' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveOwnerAPI).toHaveBeenCalled());
    const [values, key] = api.saveOwnerAPI.mock.calls[0];
    expect(values).toMatchObject({
      documentType: 'CC',
      documentNumber: '1020304050',
      mobile: '3001234567',
      consent: { method: 'PAPER_SIGNED', channels: { whatsapp: true, email: false } }
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalled();
  });

  it('un documento repetido ofrece abrir el propietario existente', async () => {
    api.saveOwnerAPI.mockRejectedValue({ response: { status: 409, data: { data: { ownId: 'o-9', name: 'Ana Gómez' } } } });
    api.getOwnerAPI.mockResolvedValue({
      data: { ownId: 'o-9', documentType: 'CC', documentNumber: '1020304050', name: 'Ana Gómez', mobile: '+573001234567' }
    });
    const ref = createRef();
    renderWithProviders(<OwnerDialog ref={ref} onSaved={vi.fn()} />);
    act(() => ref.current.newItem());
    const dialog = await screen.findByRole('dialog', { name: 'Nuevo propietario' });
    await fill(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByText(/Ya existe un propietario con ese documento: Ana Gómez/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Abrir propietario' }));
    await waitFor(() => expect(api.getOwnerAPI).toHaveBeenCalledWith('o-9'));
    expect(await screen.findByRole('dialog', { name: 'Editar propietario' })).toBeInTheDocument();
    expect(screen.queryByText('Autorización de datos (Ley 1581)')).not.toBeInTheDocument();
  });

  it('resume la autorización vigente por sus canales', () => {
    expect(consentSummary(null)).toBe('Sin consentimiento vigente');
    expect(consentSummary({ channels: { email: true, sms: false, whatsapp: true } })).toBe('Vigente: correo y WhatsApp');
    expect(consentSummary({ channels: {} })).toBe('Vigente, sin canales de contacto');
  });
});
