import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({
  saveVaccinationAPI: vi.fn(),
  closeVaccinationAPI: vi.fn(),
  correctVaccinationAPI: vi.fn(),
  previewNextDoseAPI: vi.fn()
}));
const records = vi.hoisted(() => ({ getVetsSelectAPI: vi.fn() }));
const vaccines = vi.hoisted(() => ({ vaccinesApi: { select: vi.fn() } }));
const auth = vi.hoisted(() => ({ user: { useId: 'aux-1' } }));
vi.mock('api/requests/vaccinationsApi', () => api);
vi.mock('api/requests/clinicalRecordsApi', () => records);
vi.mock('api/requests/vaccinesApi', () => vaccines);
vi.mock('hooks/useAuth', () => ({ default: () => auth }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: VaccinationDialog } = await import('views/clinical/vaccinations/components/VaccinationDialog');

const setup = async (target) => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<VaccinationDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open(target));
  return { onSaved };
};

describe('VaccinationDialog (ADR-0011)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vaccines.vaccinesApi.select.mockResolvedValue({ data: [{ value: 'v-1', label: 'Rabia' }] });
    records.getVetsSelectAPI.mockResolvedValue({ data: [{ value: 'vet-1', label: 'Vera Vet' }] });
    api.previewNextDoseAPI.mockResolvedValue({ data: { boosterDays: 365, nextDoseDate: '2027-12-19' } });
  });

  it('el auxiliar registra nombrando al veterinario; se sugiere la próxima dosis y no puede cerrar', async () => {
    auth.user = { useId: 'aux-1' };
    api.saveVaccinationAPI.mockResolvedValue({ data: { message: 'Vacunación registrada.', clrId: 'c-1' } });
    const { onSaved } = await setup({ mode: 'create', petId: 'p-1', speciesId: 's-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Registrar vacuna' });
    expect(vaccines.vaccinesApi.select).toHaveBeenCalledWith({ speId: 's-1' });
    expect(within(dialog).queryByRole('button', { name: 'Guardar y cerrar' })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Veterinario responsable' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Vera Vet' }));
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Vacuna del catálogo' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Rabia' }));
    expect(await within(dialog).findByText(/Sugerida: 19 dic 2027/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveVaccinationAPI).toHaveBeenCalled());
    const [values, key] = api.saveVaccinationAPI.mock.calls[0];
    expect(values).toMatchObject({ petId: 'p-1', vetId: 'vet-1', vaccineId: 'v-1', vaccineOther: null, nextDoseDate: '2027-12-19' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(api.closeVaccinationAPI).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith('c-1');
  });

  it('el veterinario queda como responsable y puede guardar y cerrar en un paso', async () => {
    auth.user = { useId: 'vet-1' };
    api.saveVaccinationAPI.mockResolvedValue({ data: { message: 'Vacunación registrada.', clrId: 'c-2' } });
    api.closeVaccinationAPI.mockResolvedValue({ data: { message: 'Vacunación cerrada.' } });
    await setup({ mode: 'create', petId: 'p-1' });
    const dialog = await screen.findByRole('dialog', { name: 'Registrar vacuna' });
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Otra (escribir)' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre de la vacuna' }), 'Leptospira importada');
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Guardar y cerrar' }));
    await waitFor(() => expect(api.closeVaccinationAPI).toHaveBeenCalledWith('c-2', expect.stringMatching(/^[0-9a-f-]{36}$/)));
    expect(api.saveVaccinationAPI.mock.calls[0][0]).toMatchObject({
      vetId: 'vet-1',
      vaccineId: null,
      vaccineOther: 'Leptospira importada'
    });
  });
});
