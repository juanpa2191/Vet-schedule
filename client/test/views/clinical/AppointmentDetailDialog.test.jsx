// Detalle de una cita (ADR-0013): atender crea la consulta y abre ese registro. El registro se abría
// desde un diálogo hijo de BaseDialog, que la recarga de la cita desmontaba: la consulta no se abría y
// la página lanzaba "Cannot read properties of null (reading 'open')" (lo encontró el recorrido de e2e/).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const appointments = vi.hoisted(() => ({
  getAppointmentAPI: vi.fn(),
  attendAppointmentAPI: vi.fn(),
  cancelAppointmentAPI: vi.fn(),
  confirmAppointmentAPI: vi.fn(),
  markNoShowAppointmentAPI: vi.fn(),
  saveAppointmentAPI: vi.fn(),
  getAppointmentsAPI: vi.fn(),
  getPetUpcomingAppointmentsAPI: vi.fn(),
  checkInAppointmentAPI: vi.fn(),
  undoCheckInAppointmentAPI: vi.fn(),
  setUrgentAppointmentAPI: vi.fn()
}));
const records = vi.hoisted(() => ({ getClinicalRecordAPI: vi.fn(), voidClinicalRecordAPI: vi.fn(), getVetsSelectAPI: vi.fn() }));
const consultations = vi.hoisted(() => ({
  getConsultationAPI: vi.fn(),
  closeConsultationAPI: vi.fn(),
  saveConsultationAPI: vi.fn(),
  correctConsultationAPI: vi.fn()
}));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
vi.mock('api/requests/appointmentsApi', () => appointments);
vi.mock('api/requests/schedulesApi', () => ({ listFreeSlotsAPI: vi.fn().mockResolvedValue({ data: [] }) }));
vi.mock('api/requests/clinicalRecordsApi', () => records);
vi.mock('api/requests/consultationsApi', () => consultations);
const dewormings = vi.hoisted(() => ({
  getDewormingLotsAPI: vi.fn(),
  previewDewormingNextDateAPI: vi.fn(),
  getDewormingAPI: vi.fn(),
  closeDewormingAPI: vi.fn(),
  saveDewormingAPI: vi.fn(),
  correctDewormingAPI: vi.fn()
}));
vi.mock('api/requests/dewormingsApi', () => dewormings);
vi.mock('api/requests/vaccinesApi', () => ({ vaccinesApi: { select: vi.fn().mockResolvedValue({ data: [] }) } }));
vi.mock('hooks/useAuth', () => ({ default: () => ({ user: { useId: 'u-1' } }) }));
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: AppointmentDetailDialog } = await import('views/clinical/appointments/components/AppointmentDetailDialog');

const APPOINTMENT = {
  aptId: 'a-1',
  petId: 'p-1',
  petName: 'Luna',
  petRecordNumber: 7,
  ownerName: 'Olga',
  ownerMobile: '+573001234567',
  vetId: 'u-1',
  vetName: 'Vera Vet',
  type: 'CONSULTATION',
  state: 'SCHEDULED',
  start: '2026-12-24T15:00:00Z',
  end: '2026-12-24T15:30:00Z',
  reason: 'Seguimiento',
  comments: null,
  allowedActions: ['edit', 'confirm', 'attend', 'cancel'],
  history: []
};

const CONSULTATION = {
  clrId: 'r-9',
  type: 'CONSULTATION',
  state: 'OPEN',
  attendedAt: '2026-12-24T15:01:00Z',
  petName: 'Luna',
  petRecordNumber: 7,
  vetName: 'Vera Vet',
  allowedActions: ['edit', 'close', 'void'],
  history: [],
  consultation: { reason: null, exams: [] }
};

describe('AppointmentDetailDialog (ADR-0013)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.allowed = new Set(['clinical.appointments.attend', 'clinical.consultations.create', 'clinical.clinicalRecords.view']);
    // La recarga después de atender tarda, como en la red: mientras, BaseDialog muestra la carga.
    appointments.getAppointmentAPI
      .mockResolvedValueOnce({ data: APPOINTMENT })
      .mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(() => resolve({ data: { ...APPOINTMENT, state: 'ATTENDED', allowedActions: [], attentionClrId: 'r-9' } }), 50)
          )
      );
    appointments.attendAppointmentAPI.mockResolvedValue({ data: { message: 'Cita atendida.', clrId: 'r-9', recordType: 'CONSULTATION' } });
    consultations.getConsultationAPI.mockResolvedValue({ data: CONSULTATION });
  });

  it('atender: consulta abre la consulta creada aunque la cita se esté recargando', async () => {
    const ref = createRef();
    render(
      <AppProviders>
        <ConfirmProvider>
          <AppointmentDetailDialog ref={ref} />
        </ConfirmProvider>
      </AppProviders>
    );
    act(() => ref.current.open('a-1'));
    const detail = await screen.findByRole('dialog');
    await userEvent.click(await within(detail).findByRole('button', { name: 'Atender: consulta' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Atender' }));

    await waitFor(() => expect(appointments.attendAppointmentAPI).toHaveBeenCalledWith('a-1', null, expect.any(String)));
    await waitFor(() => expect(consultations.getConsultationAPI).toHaveBeenCalledWith('r-9'));
    // Terminada la recarga de la cita, la consulta sigue abierta encima.
    expect(await within(detail).findByText('Atendida')).toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: /^Consulta · / })).toBeInTheDocument();
    expect(screen.getByText('En elaboración')).toBeInTheDocument();
  });

  it('atender: desparasitación la registra con la cita y abre el registro (ADR-0021)', async () => {
    permissions.allowed.add('clinical.dewormings.create');
    dewormings.getDewormingLotsAPI.mockResolvedValue({ data: [] });
    dewormings.previewDewormingNextDateAPI.mockResolvedValue({ data: { nextDate: '2027-01-23' } });
    dewormings.getDewormingAPI.mockResolvedValue({ data: { ...CONSULTATION, clrId: 'r-10', type: 'DEWORMING', consultation: undefined, deworming: { type: 'EXTERNAL', productName: 'Bravecto', productOther: 'Bravecto' } } });
    appointments.attendAppointmentAPI.mockResolvedValue({ data: { message: 'Cita atendida.', clrId: 'r-10', recordType: 'DEWORMING' } });
    const ref = createRef();
    render(
      <AppProviders>
        <ConfirmProvider>
          <AppointmentDetailDialog ref={ref} />
        </ConfirmProvider>
      </AppProviders>
    );
    act(() => ref.current.open('a-1'));
    const detail = await screen.findByRole('dialog');
    await userEvent.click(await within(detail).findByRole('button', { name: 'Atender: desparasitación' }));
    await userEvent.click(within(detail).getByRole('radio', { name: 'Externa' }));
    await userEvent.click(within(detail).getByRole('radio', { name: 'Otro (escribir)' }));
    await userEvent.type(within(detail).getByRole('textbox', { name: 'Nombre del producto' }), 'Bravecto');
    await userEvent.click(within(detail).getByRole('button', { name: 'Atender y registrar' }));
    await waitFor(() => expect(appointments.attendAppointmentAPI).toHaveBeenCalled());
    const [aptId, vaccination, key, deworming] = appointments.attendAppointmentAPI.mock.calls[0];
    expect([aptId, vaccination, key]).toEqual(['a-1', null, expect.any(String)]);
    expect(deworming).toMatchObject({ type: 'EXTERNAL', productOther: 'Bravecto', lotId: null, quantity: null, nextDate: '2027-01-23' });
    await waitFor(() => expect(dewormings.getDewormingAPI).toHaveBeenCalledWith('r-10'));
  });

  it('llegó: con el permiso de registrar llegadas marca la llegada; en sala muestra la hora y urgente (ADR-0022)', async () => {
    permissions.allowed = new Set(['clinical.appointments.checkIn']);
    appointments.getAppointmentAPI.mockReset();
    appointments.getAppointmentAPI
      .mockResolvedValueOnce({ data: { ...APPOINTMENT, allowedActions: ['edit', 'checkIn', 'attend', 'cancel'] } })
      .mockResolvedValue({
        data: { ...APPOINTMENT, state: 'ARRIVED', arrivedAt: '2026-12-24T14:58:00Z', urgent: true, allowedActions: ['edit', 'undoCheckIn', 'urgent', 'attend', 'cancel'] }
      });
    appointments.checkInAppointmentAPI.mockResolvedValue({ data: { message: 'Llegada registrada.' } });
    const ref = createRef();
    render(
      <AppProviders>
        <ConfirmProvider>
          <AppointmentDetailDialog ref={ref} />
        </ConfirmProvider>
      </AppProviders>
    );
    act(() => ref.current.open('a-1'));
    const detail = await screen.findByRole('dialog');
    await userEvent.click(await within(detail).findByRole('button', { name: 'Llegó' }));
    await waitFor(() => expect(appointments.checkInAppointmentAPI).toHaveBeenCalledWith('a-1', expect.any(String)));
    expect(await within(detail).findByText('En sala')).toBeInTheDocument();
    expect(within(detail).getByText('Urgente')).toBeInTheDocument();
    expect(within(detail).getByText('Llegada')).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Deshacer llegada' })).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Quitar urgente' })).toBeInTheDocument();
  });
});
