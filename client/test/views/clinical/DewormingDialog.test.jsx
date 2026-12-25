import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({
  saveDewormingAPI: vi.fn(),
  closeDewormingAPI: vi.fn(),
  correctDewormingAPI: vi.fn(),
  previewDewormingNextDateAPI: vi.fn(),
  getDewormingLotsAPI: vi.fn()
}));
const records = vi.hoisted(() => ({ getVetsSelectAPI: vi.fn() }));
const auth = vi.hoisted(() => ({ user: { useId: 'aux-1' } }));
vi.mock('api/requests/dewormingsApi', () => api);
vi.mock('api/requests/clinicalRecordsApi', () => records);
vi.mock('hooks/useAuth', () => ({ default: () => auth }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: DewormingDialog } = await import('views/clinical/dewormings/components/DewormingDialog');

const LOT = { value: 'lot-a1', label: 'Milbemax · lote A1 · vence 2027-03-01 · 3.00 tabletas', unit: 'TABLET', stock: '3.00' };

const setup = async (target) => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<DewormingDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open(target));
  return { onSaved };
};

describe('DewormingDialog (ADR-0021)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    records.getVetsSelectAPI.mockResolvedValue({ data: [{ value: 'vet-1', label: 'Vera Vet' }] });
    api.getDewormingLotsAPI.mockResolvedValue({ data: [LOT] });
    api.previewDewormingNextDateAPI.mockImplementation(async (type) => ({ data: { nextDate: type === 'INTERNAL' ? '2027-03-25' : '2027-01-24' } }));
  });

  it('el auxiliar registra con un lote del inventario y la cantidad; se sugiere la próxima fecha y no puede cerrar', async () => {
    auth.user = { useId: 'aux-1' };
    api.saveDewormingAPI.mockResolvedValue({ data: { message: 'Desparasitación registrada.', clrId: 'd-1' } });
    const { onSaved } = await setup({ mode: 'create', petId: 'p-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Registrar desparasitación' });
    expect(within(dialog).queryByRole('button', { name: 'Guardar y cerrar' })).not.toBeInTheDocument();
    expect(await within(dialog).findByText(/Sugerida: 25 mar 2027/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Veterinario responsable' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Vera Vet' }));
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Lote del inventario' }));
    await userEvent.click(await screen.findByRole('option', { name: /lote A1/ }));
    expect(await within(dialog).findByText(/Disponible: 3,00/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Cantidad usada' }), '0,5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveDewormingAPI).toHaveBeenCalled());
    const [values, key] = api.saveDewormingAPI.mock.calls[0];
    expect(values).toMatchObject({ petId: 'p-1', vetId: 'vet-1', type: 'INTERNAL', lotId: 'lot-a1', quantity: '0.50', productOther: null, nextDate: '2027-03-25', route: 'ORAL' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(api.closeDewormingAPI).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith('d-1');
  });

  it('con un lote, la cantidad es obligatoria', async () => {
    auth.user = { useId: 'vet-1' };
    await setup({ mode: 'create', petId: 'p-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Registrar desparasitación' });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Lote del inventario' }));
    await userEvent.click(await screen.findByRole('option', { name: /lote A1/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByText('Escribe la cantidad usada.')).toBeInTheDocument();
    expect(api.saveDewormingAPI).not.toHaveBeenCalled();
  });

  it('el veterinario registra un producto escrito de los dos tipos y guarda y cierra en un paso', async () => {
    auth.user = { useId: 'vet-1' };
    api.saveDewormingAPI.mockResolvedValue({ data: { message: 'Desparasitación registrada.', clrId: 'd-2' } });
    api.closeDewormingAPI.mockResolvedValue({ data: { message: 'Desparasitación cerrada.' } });
    await setup({ mode: 'create', petId: 'p-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Registrar desparasitación' });
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Las dos' }));
    await waitFor(() => expect(api.previewDewormingNextDateAPI).toHaveBeenCalledWith('BOTH', undefined));
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Otro (escribir)' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre del producto' }), 'Simparica Trio');
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Guardar y cerrar' }));
    await waitFor(() => expect(api.closeDewormingAPI).toHaveBeenCalledWith('d-2', expect.stringMatching(/^[0-9a-f-]{36}$/)));
    expect(api.saveDewormingAPI.mock.calls[0][0]).toMatchObject({ vetId: 'vet-1', type: 'BOTH', lotId: null, quantity: null, productOther: 'Simparica Trio', nextDate: '2027-01-24' });
  });

  it('corregir una cerrada pide el motivo y no vuelve a sugerir la fecha', async () => {
    auth.user = { useId: 'vet-1' };
    api.correctDewormingAPI.mockResolvedValue({ data: { message: 'Desparasitación corregida.' } });
    const deworming = { type: 'EXTERNAL', lotId: null, quantity: null, productOther: 'Bravecto', dose: null, route: 'ORAL', weightKg: '4.200', nextDate: '2027-03-01', observations: null };
    await setup({ mode: 'correct', clrId: 'd-3', deworming });
    const dialog = await screen.findByRole('dialog', { name: 'Corregir desparasitación' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar corrección' }));
    expect(await within(dialog).findByText('Falta el motivo de la corrección.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Motivo de la corrección' }), 'Peso mal digitado en la atención');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar corrección' }));
    await waitFor(() => expect(api.correctDewormingAPI).toHaveBeenCalled());
    expect(api.correctDewormingAPI.mock.calls[0][0]).toMatchObject({ clrId: 'd-3', correctionReason: 'Peso mal digitado en la atención', productOther: 'Bravecto', weightKg: '4.200' });
    expect(api.previewDewormingNextDateAPI).not.toHaveBeenCalled();
  });
});
