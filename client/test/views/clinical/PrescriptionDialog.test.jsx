import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({
  savePrescriptionAPI: vi.fn(),
  closePrescriptionAPI: vi.fn(),
  correctPrescriptionAPI: vi.fn(),
  getPrescriptionOriginsAPI: vi.fn(),
  getPrescriptionPdfAPI: vi.fn()
}));
vi.mock('api/requests/prescriptionsApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: PrescriptionDialog } = await import('views/clinical/prescriptions/components/PrescriptionDialog');

const setup = async (target) => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<PrescriptionDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open(target));
  return { onSaved };
};

describe('PrescriptionDialog (ADR-0012)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getPrescriptionOriginsAPI.mockResolvedValue({ data: [] });
  });

  it('pide medicamento, dosis, frecuencia y duración; guarda y cierra con una clave', async () => {
    api.savePrescriptionAPI.mockResolvedValue({ data: { message: 'Fórmula creada.', clrId: 'f-1', number: 7 } });
    api.closePrescriptionAPI.mockResolvedValue({ data: { message: 'Fórmula cerrada.' } });
    const { onSaved } = await setup({ mode: 'create', petId: 'p-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Nueva fórmula' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar y cerrar' }));
    expect(await within(dialog).findByText(/Falta el medicamento\./)).toBeInTheDocument();
    expect(api.savePrescriptionAPI).not.toHaveBeenCalled();
    const row = within(dialog).getByRole('group', { name: 'Medicamento 1' });
    await userEvent.type(within(row).getByRole('textbox', { name: 'Medicamento' }), 'Amoxicilina');
    await userEvent.type(within(row).getByRole('textbox', { name: 'Dosis' }), '1 tableta');
    await userEvent.type(within(row).getByRole('textbox', { name: 'Frecuencia' }), 'cada 12 horas');
    await userEvent.type(within(row).getByRole('textbox', { name: 'Duración' }), '7 días');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar y cerrar' }));
    await waitFor(() => expect(api.closePrescriptionAPI).toHaveBeenCalledWith('f-1', expect.stringMatching(/^[0-9a-f-]{36}$/)));
    const [values, key] = api.savePrescriptionAPI.mock.calls[0];
    expect(values).toMatchObject({
      petId: 'p-1',
      items: [expect.objectContaining({ drug: 'Amoxicilina', dose: '1 tableta', frequency: 'cada 12 horas', duration: '7 días' })]
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalledWith('f-1');
  });
});
