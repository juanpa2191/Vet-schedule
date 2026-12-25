// Sala de espera (ADR-0022): cuatro columnas, acciones según el estado y los permisos, "Se fue" con el
// motivo prellenado, llegada sin cita y actualización al volver a la pestaña.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forwardRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const appointments = vi.hoisted(() => ({
  listWaitingRoomAPI: vi.fn(),
  checkInAppointmentAPI: vi.fn(),
  undoCheckInAppointmentAPI: vi.fn(),
  setUrgentAppointmentAPI: vi.fn(),
  walkInAppointmentAPI: vi.fn(),
  cancelAppointmentAPI: vi.fn()
}));
const pets = vi.hoisted(() => ({ paginationPetsAPI: vi.fn(), getPetPhotoAPI: vi.fn() }));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const navigate = vi.hoisted(() => vi.fn());
const detail = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('api/requests/appointmentsApi', () => appointments);
vi.mock('api/requests/petsApi', () => pets);
vi.mock('api/requests/clinicalRecordsApi', () => ({ getVetsSelectAPI: vi.fn().mockResolvedValue({ data: [{ value: 'u-1', label: 'Vera Vet' }] }) }));
vi.mock('hooks/useAuth', () => ({ default: () => ({ user: { useId: 'u-9' } }) }));
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => navigate }));
// El detalle de la cita y el registro clínico tienen sus propias pruebas: aquí basta saber que se abren.
vi.mock('views/clinical/appointments/components/AppointmentDetailDialog', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    default: forwardRef(function DetailStub(_props, ref) {
      useImperativeHandle(ref, () => detail);
      return null;
    })
  };
});
vi.mock('views/clinical/clinicalRecords/components/ClinicalRecordDialog', () => ({ default: forwardRef(() => null) }));

const { default: WaitingRoomPage } = await import('views/clinical/appointments/WaitingRoomPage');

const base = (aptId, petName, extra = {}) => ({
  aptId,
  petId: `p-${aptId}`,
  ownId: `o-${aptId}`,
  petName,
  petRecordNumber: 7,
  ownerName: 'Olga',
  vetId: 'u-1',
  vetName: 'Vera Vet',
  type: 'CONSULTATION',
  start: '2026-12-25T15:00:00Z',
  end: '2026-12-25T15:30:00Z',
  reason: 'Control',
  urgent: false,
  walkIn: false,
  allowedActions: [],
  ...extra
});

const ROOM = {
  date: '2026-12-25',
  upcoming: [base('a-1', 'Luna', { state: 'CONFIRMED', allowedActions: ['edit', 'checkIn', 'attend', 'noShow', 'cancel'] })],
  waiting: [
    base('a-2', 'Toby', {
      state: 'ARRIVED',
      arrivedAt: '2026-12-25T14:50:00Z',
      waitingMinutes: 25,
      urgent: true,
      walkIn: true,
      allowedActions: ['edit', 'urgent', 'attend', 'cancel']
    }),
    base('a-3', 'Kira', { state: 'ARRIVED', arrivedAt: '2026-12-25T14:55:00Z', waitingMinutes: 20, allowedActions: ['edit', 'undoCheckIn', 'urgent', 'attend', 'cancel'] })
  ],
  inAttention: [base('a-4', 'Max', { state: 'ATTENDED', attentionClrId: 'r-4', recordState: 'OPEN', attentionStartedAt: '2026-12-25T14:40:00Z' })],
  attended: [
    base('a-5', 'Nala', { state: 'ATTENDED', attentionClrId: 'r-5', recordState: 'CLOSED', hasSale: false }),
    base('a-6', 'Rocky', { state: 'ATTENDED', attentionClrId: 'r-6', recordState: 'CLOSED', hasSale: true })
  ],
  waitingCount: 2,
  longestWaitMinutes: 25
};

const setup = async () => {
  render(
    <MemoryRouter>
      <AppProviders>
        <ConfirmProvider>
          <WaitingRoomPage />
        </ConfirmProvider>
      </AppProviders>
    </MemoryRouter>
  );
  await screen.findByRole('article', { name: 'Luna' });
};

const column = (name) => screen.getByRole('region', { name });
const card = (columnName, petName) => within(column(columnName)).getByRole('article', { name: petName });

describe('WaitingRoomPage (ADR-0022)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.allowed = new Set([
      'clinical.appointments.view',
      'clinical.appointments.checkIn',
      'clinical.appointments.attend',
      'clinical.appointments.cancel',
      'clinical.clinicalRecords.view',
      'billing.sales.create'
    ]);
    appointments.listWaitingRoomAPI.mockResolvedValue({ data: ROOM });
  });

  it('reparte las citas en las cuatro columnas, con la espera, urgente y sin cita', async () => {
    await setup();
    expect(within(column('Por llegar')).getByText(/Confirmada/)).toBeInTheDocument();
    expect(within(column('En sala')).getAllByRole('article').map((item) => item.getAttribute('aria-label'))).toEqual(['Toby', 'Kira']);
    const toby = card('En sala', 'Toby');
    expect(within(toby).getByText(/Espera 25 min/)).toBeInTheDocument();
    expect(within(toby).getByText('Urgente')).toBeInTheDocument();
    expect(within(toby).getByText('Sin cita')).toBeInTheDocument();
    // Una llegada sin cita no se deshace; la agendada sí.
    expect(within(toby).queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
    expect(within(card('En sala', 'Kira')).getByRole('button', { name: 'Deshacer' })).toBeInTheDocument();
    expect(within(card('En atención', 'Max')).getByText(/En atención desde/)).toBeInTheDocument();
    // "Cobrar" solo si la atención no tiene venta.
    expect(within(card('Atendidos hoy', 'Nala')).getByRole('button', { name: 'Cobrar' })).toBeInTheDocument();
    expect(within(card('Atendidos hoy', 'Rocky')).queryByRole('button', { name: 'Cobrar' })).not.toBeInTheDocument();
  });

  it('Llegó registra la llegada y recarga la sala; Atender abre el detalle de la cita', async () => {
    appointments.checkInAppointmentAPI.mockResolvedValue({ data: { message: 'Llegada registrada.' } });
    await setup();
    await userEvent.click(within(card('Por llegar', 'Luna')).getByRole('button', { name: 'Llegó' }));
    await waitFor(() => expect(appointments.checkInAppointmentAPI).toHaveBeenCalledWith('a-1', expect.any(String)));
    await waitFor(() => expect(appointments.listWaitingRoomAPI).toHaveBeenCalledTimes(2));
    await userEvent.click(within(card('En sala', 'Kira')).getByRole('button', { name: 'Atender' }));
    expect(detail.open).toHaveBeenCalledWith('a-3', expect.any(Function));
  });

  it('Se fue cancela la cita con el motivo prellenado', async () => {
    appointments.cancelAppointmentAPI.mockResolvedValue({ data: { message: 'Cita cancelada.' } });
    await setup();
    await userEvent.click(within(card('En sala', 'Kira')).getByRole('button', { name: 'Se fue' }));
    const dialog = await screen.findByRole('dialog', { name: 'Se fue sin ser atendido' });
    expect(within(dialog).getByRole('textbox', { name: 'Motivo' })).toHaveValue('Se fue sin ser atendido');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar salida' }));
    await waitFor(() => expect(appointments.cancelAppointmentAPI).toHaveBeenCalledWith('a-3', 'Se fue sin ser atendido', expect.any(String)));
  });

  it('Cobrar lleva a la venta con el propietario y la mascota', async () => {
    await setup();
    await userEvent.click(within(card('Atendidos hoy', 'Nala')).getByRole('button', { name: 'Cobrar' }));
    expect(navigate).toHaveBeenCalledWith('/billing/sales?ownId=o-a-5&petId=p-a-5');
  });

  it('sin el permiso de registrar llegadas no ofrece Llegó, Deshacer, Urgente ni Llegó sin cita', async () => {
    permissions.allowed = new Set(['clinical.appointments.view', 'clinical.appointments.attend']);
    await setup();
    expect(screen.queryByRole('button', { name: 'Llegó sin cita' })).not.toBeInTheDocument();
    expect(within(card('Por llegar', 'Luna')).queryByRole('button', { name: 'Llegó' })).not.toBeInTheDocument();
    expect(within(card('En sala', 'Kira')).queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
    expect(within(card('En sala', 'Kira')).queryByRole('button', { name: 'Urgente' })).not.toBeInTheDocument();
    expect(within(card('En sala', 'Kira')).getByRole('button', { name: 'Atender' })).toBeInTheDocument();
  });

  it('se actualiza cada 30 segundos y al volver a la pestaña', async () => {
    const interval = vi.spyOn(window, 'setInterval');
    await setup();
    expect(interval).toHaveBeenCalledWith(expect.any(Function), 30_000);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(appointments.listWaitingRoomAPI).toHaveBeenCalledTimes(2));
    interval.mockRestore();
  });

  it('Llegó sin cita registra la mascota con el veterinario, el motivo y la marca de urgente', async () => {
    pets.paginationPetsAPI.mockResolvedValue({ data: { results: [{ petId: 'p-9', name: 'Coco', recordNumber: 9, ownerName: 'Ana', staId: 1, deceasedAt: null }] } });
    appointments.walkInAppointmentAPI.mockResolvedValue({ data: { message: 'Llegada sin cita registrada.', aptId: 'a-9' } });
    await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Llegó sin cita' }));
    const dialog = await screen.findByRole('dialog', { name: 'Llegó sin cita' });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Mascota' }));
    await userEvent.type(within(dialog).getByRole('combobox', { name: 'Mascota' }), 'Co');
    await userEvent.click(await screen.findByRole('option', { name: /Coco/ }));
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Veterinario' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Vera Vet' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Cojea');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Urgente/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar llegada' }));
    await waitFor(() =>
      expect(appointments.walkInAppointmentAPI).toHaveBeenCalledWith(
        { petId: 'p-9', vetId: 'u-1', type: 'CONSULTATION', reason: 'Cojea', urgent: true },
        expect.any(String)
      )
    );
  });
});
