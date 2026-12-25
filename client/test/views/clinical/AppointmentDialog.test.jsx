import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ saveAppointmentAPI: vi.fn() }));
const records = vi.hoisted(() => ({ getVetsSelectAPI: vi.fn() }));
const schedules = vi.hoisted(() => ({ listFreeSlotsAPI: vi.fn() }));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
vi.mock('api/requests/schedulesApi', () => schedules);
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('api/requests/appointmentsApi', () => api);
vi.mock('api/requests/clinicalRecordsApi', () => records);
vi.mock('api/requests/petsApi', () => ({ paginationPetsAPI: vi.fn() }));
vi.mock('hooks/useAuth', () => ({ default: () => ({ user: { useId: 'vet-1' } }) }));
vi.mock('services/ToastService', () => ({
  apiErrorMessage: (err, fallback) => err?.response?.data?.message ?? fallback,
  showError: vi.fn(),
  showSuccess: vi.fn()
}));

const toast = await import('services/ToastService');
const { default: AppointmentDialog } = await import('views/clinical/appointments/components/AppointmentDialog');

const START = '2027-01-10T15:00:00.000Z';

const setup = async (target) => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<AppointmentDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open(target));
  return { onSaved };
};

describe('AppointmentDialog (ADR-0013)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.allowed = new Set();
    records.getVetsSelectAPI.mockResolvedValue({ data: [{ value: 'vet-1', label: 'Vera Vet' }] });
    schedules.listFreeSlotsAPI.mockResolvedValue({ data: [] });
  });

  it('desde la ficha: mascota fija, el veterinario que agenda y 30 minutos por defecto, con una clave', async () => {
    api.saveAppointmentAPI.mockResolvedValue({ data: { message: 'Cita agendada.', aptId: 'a-1' } });
    const { onSaved } = await setup({ petId: 'p-1', petLabel: 'Toby · historia 1', start: START });
    const dialog = await screen.findByRole('dialog', { name: 'Agendar cita' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveAppointmentAPI).toHaveBeenCalled());
    const [values, key] = api.saveAppointmentAPI.mock.calls[0];
    expect(values).toMatchObject({ petId: 'p-1', vetId: 'vet-1', type: 'CONSULTATION', start: START, end: '2027-01-10T15:30:00.000Z' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalledWith('a-1');
  });

  it('un cruce de horario muestra el mensaje del servidor con la cita que choca', async () => {
    api.saveAppointmentAPI.mockRejectedValue({
      response: { data: { message: 'El veterinario ya tiene una cita de 10:00 a 10:30 con Luna.' } }
    });
    await setup({ petId: 'p-1', petLabel: 'Toby', start: START });
    const dialog = await screen.findByRole('dialog', { name: 'Agendar cita' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(toast.showError).toHaveBeenCalledWith('El veterinario ya tiene una cita de 10:00 a 10:30 con Luna.'));
  });

  it('editar no manda la mascota ni una clave nueva', async () => {
    api.saveAppointmentAPI.mockResolvedValue({ data: { message: 'Cita guardada.' } });
    await setup({
      appointment: {
        aptId: 'a-1',
        petId: 'p-1',
        petName: 'Toby',
        vetId: 'vet-1',
        type: 'CONTROL',
        start: START,
        end: '2027-01-10T15:45:00.000Z',
        reason: 'Control',
        comments: null
      }
    });
    const dialog = await screen.findByRole('dialog', { name: 'Editar cita' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveAppointmentAPI).toHaveBeenCalled());
    const [values, key] = api.saveAppointmentAPI.mock.calls[0];
    expect(values).toEqual(expect.objectContaining({ aptId: 'a-1', type: 'CONTROL', end: '2027-01-10T15:45:00.000Z' }));
    expect(values.petId).toBeUndefined();
    expect(key).toBeNull();
  });

  it('sugiere las horas libres del veterinario ese día y un clic las pone en el inicio (ADR-0019)', async () => {
    schedules.listFreeSlotsAPI.mockResolvedValue({
      data: [
        { start: '2027-01-10T13:00:00.000Z', end: '2027-01-10T13:30:00.000Z', label: '08:00' },
        { start: '2027-01-10T13:15:00.000Z', end: '2027-01-10T13:45:00.000Z', label: '08:15' }
      ]
    });
    api.saveAppointmentAPI.mockResolvedValue({ data: { message: 'Cita agendada.', aptId: 'a-1' } });
    await setup({ petId: 'p-1', petLabel: 'Toby', start: START });
    const dialog = await screen.findByRole('dialog', { name: 'Agendar cita' });
    await waitFor(() => expect(schedules.listFreeSlotsAPI).toHaveBeenCalledWith(expect.objectContaining({ vetId: 'vet-1', minutes: 30 })));
    await userEvent.click(await within(dialog).findByRole('button', { name: '08:15' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveAppointmentAPI).toHaveBeenCalled());
    expect(api.saveAppointmentAPI.mock.calls[0][0]).toMatchObject({ start: '2027-01-10T13:15:00.000Z', end: '2027-01-10T13:45:00.000Z' });
    expect(api.saveAppointmentAPI.mock.calls[0][0].outsideHours).toBeUndefined();
  });

  it('la marca de urgencia fuera de horario solo aparece con el permiso y se manda marcada', async () => {
    api.saveAppointmentAPI.mockResolvedValue({ data: { message: 'Cita agendada.', aptId: 'a-1' } });
    await setup({ petId: 'p-1', petLabel: 'Toby', start: START });
    let dialog = await screen.findByRole('dialog', { name: 'Agendar cita' });
    expect(within(dialog).queryByLabelText('Fuera de horario (urgencia)')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    permissions.allowed = new Set(['clinical.appointments.outsideHours']);
    await setup({ petId: 'p-1', petLabel: 'Toby', start: START });
    dialog = (await screen.findAllByRole('dialog', { name: 'Agendar cita' })).at(-1);
    await userEvent.click(within(dialog).getByLabelText('Fuera de horario (urgencia)'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.saveAppointmentAPI).toHaveBeenCalled());
    expect(api.saveAppointmentAPI.mock.calls[0][0]).toMatchObject({ outsideHours: true });
  });
});
