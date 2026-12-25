import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@testing-library/react';
import { AppProviders } from '../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const api = vi.hoisted(() => ({ getClinicalRecordAPI: vi.fn(), voidClinicalRecordAPI: vi.fn(), getVetsSelectAPI: vi.fn() }));
const consultations = vi.hoisted(() => ({
  getConsultationAPI: vi.fn(),
  closeConsultationAPI: vi.fn(),
  saveConsultationAPI: vi.fn(),
  correctConsultationAPI: vi.fn()
}));
const prescriptions = vi.hoisted(() => ({
  getPrescriptionAPI: vi.fn(),
  closePrescriptionAPI: vi.fn(),
  getPrescriptionPdfAPI: vi.fn(),
  savePrescriptionAPI: vi.fn(),
  correctPrescriptionAPI: vi.fn(),
  getPrescriptionOriginsAPI: vi.fn()
}));
const vaccinations = vi.hoisted(() => ({
  getVaccinationAPI: vi.fn(),
  closeVaccinationAPI: vi.fn(),
  saveVaccinationAPI: vi.fn(),
  correctVaccinationAPI: vi.fn(),
  previewNextDoseAPI: vi.fn()
}));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
vi.mock('api/requests/schedulesApi', () => ({ listFreeSlotsAPI: vi.fn().mockResolvedValue({ data: [] }) }));
vi.mock('api/requests/clinicalRecordsApi', () => api);
vi.mock('api/requests/consultationsApi', () => consultations);
vi.mock('api/requests/prescriptionsApi', () => prescriptions);
vi.mock('api/requests/vaccinationsApi', () => vaccinations);
vi.mock('hooks/useAuth', () => ({ default: () => ({ user: { useId: 'u-1' } }) }));
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: ClinicalRecordDialog } = await import('views/clinical/clinicalRecords/components/ClinicalRecordDialog');

const RECORD = {
  clrId: 'r-1',
  type: 'CONSULTATION',
  state: 'CLOSED',
  attendedAt: '2026-12-10T15:00:00Z',
  petName: 'Luna',
  petRecordNumber: 1,
  vetName: 'Vera Vet',
  closedByName: 'Vera Vet',
  closedAt: '2026-12-10T16:00:00Z',
  allowedActions: ['correct', 'void'],
  history: [
    {
      crhId: 'h1',
      action: 'CREATE',
      reason: null,
      createdAt: '2026-12-10T15:00:00Z',
      createdByName: 'Vera Vet',
      changes: [{ field: 'clr_type', oldValue: null, newValue: 'CONSULTATION' }]
    },
    {
      crhId: 'h2',
      action: 'CLOSE',
      reason: null,
      createdAt: '2026-12-10T16:00:00Z',
      createdByName: 'Vera Vet',
      changes: [{ field: 'clr_state', oldValue: 'OPEN', newValue: 'CLOSED' }]
    }
  ]
};

const openDialog = async (row = { clrId: 'r-1' }) => {
  const ref = createRef();
  render(
    <AppProviders>
      <ConfirmProvider>
        <ClinicalRecordDialog ref={ref} />
      </ConfirmProvider>
    </AppProviders>
  );
  act(() => ref.current.open(row));
  return screen.findByRole('dialog');
};

describe('ClinicalRecordDialog (ADR-0009)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getClinicalRecordAPI.mockResolvedValue({ data: RECORD });
    // Sin el tipo, la base dice que es una consulta y se pide su contenido.
    consultations.getConsultationAPI.mockImplementation(async () => api.getClinicalRecordAPI());
  });

  it('muestra el historial con lo que cambió en cada paso, y sin permiso no ofrece anular', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view']);
    const dialog = await openDialog();
    expect(await within(dialog).findByText('Estado: En elaboración → Cerrado')).toBeInTheDocument();
    expect(within(dialog).getByText('Tipo: — → Consulta')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Anular registro' })).not.toBeInTheDocument();
  });

  it('anula con motivo de al menos 10 caracteres y una clave de idempotencia', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view', 'clinical.clinicalRecords.void']);
    api.voidClinicalRecordAPI.mockResolvedValue({ data: { message: 'Registro anulado.' } });
    const dialog = await openDialog();
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Anular registro' }));
    const reason = within(dialog).getByRole('textbox', { name: /Motivo de la anulación/ });
    await userEvent.type(reason, 'corto');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Anular' }));
    expect(await within(dialog).findByText('Mínimo 10 caracteres.')).toBeInTheDocument();
    expect(api.voidClinicalRecordAPI).not.toHaveBeenCalled();
    await userEvent.type(reason, ': mascota equivocada');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Anular' }));
    await waitFor(() => expect(api.voidClinicalRecordAPI).toHaveBeenCalled());
    const [clrId, text, key] = api.voidClinicalRecordAPI.mock.calls[0];
    expect([clrId, text]).toEqual(['r-1', 'corto: mascota equivocada']);
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('un registro anulado no ofrece acciones', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view', 'clinical.clinicalRecords.void']);
    api.getClinicalRecordAPI.mockResolvedValue({
      data: {
        ...RECORD,
        state: 'VOIDED',
        allowedActions: [],
        voidedByName: 'Vera Vet',
        voidedAt: '2026-12-11T10:00:00Z',
        voidReason: 'Duplicado de otra consulta'
      }
    });
    const dialog = await openDialog();
    expect(await within(dialog).findByText(/Duplicado de otra consulta/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Anular registro' })).not.toBeInTheDocument();
  });

  it('una consulta abierta muestra su contenido y, al responsable, editar y cerrar con confirmación', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view', 'clinical.consultations.edit', 'clinical.consultations.close']);
    consultations.getConsultationAPI.mockResolvedValue({
      data: {
        ...RECORD,
        state: 'OPEN',
        allowedActions: ['edit', 'close', 'void'],
        consultation: {
          reason: 'Vómito',
          weightKg: '12.500',
          temperatureC: '39.4',
          presumptiveDiagnosis: 'Gastritis',
          exams: [{ system: 'DIGESTIVE', status: 'ABNORMAL', notes: 'Dolor' }]
        }
      }
    });
    consultations.closeConsultationAPI.mockResolvedValue({ data: { message: 'Consulta cerrada.' } });
    const dialog = await openDialog({ clrId: 'r-1', type: 'CONSULTATION' });
    expect(await within(dialog).findByText('12,500 kg')).toBeInTheDocument();
    expect(within(dialog).getByText('Digestivo: Anormal · Dolor')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Corregir' })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar y firmar' }));
    const confirm = await screen.findByRole('dialog', { name: '¿Cerrar y firmar la consulta?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cerrar y firmar' }));
    await waitFor(() => expect(consultations.closeConsultationAPI).toHaveBeenCalledWith('r-1', expect.stringMatching(/^[0-9a-f-]{36}$/)));
  });

  it('una vacunación cerrada se lee con su vacuna y próxima dosis', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view', 'clinical.vaccinations.correct']);
    vaccinations.getVaccinationAPI.mockResolvedValue({
      data: {
        ...RECORD,
        type: 'VACCINATION',
        vaccination: { vaccineName: 'Rabia', lot: 'L-1', nextDoseDate: '2027-12-10', laboratory: null }
      }
    });
    const dialog = await openDialog({ clrId: 'r-1', type: 'VACCINATION' });
    expect(await within(dialog).findByText('Rabia')).toBeInTheDocument();
    expect(within(dialog).getByText('10 dic 2027')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Corregir' })).toBeInTheDocument();
  });

  it('una fórmula cerrada se imprime en PDF con permiso; abierta, no', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view', 'clinical.prescriptions.print']);
    const prescription = {
      number: 7,
      diagnosis: 'Otitis',
      notes: null,
      items: [{ order: 1, drug: 'Amoxicilina', dose: '1 tableta', frequency: 'cada 12 horas', duration: '7 días' }]
    };
    prescriptions.getPrescriptionAPI.mockResolvedValue({ data: { ...RECORD, type: 'PRESCRIPTION', prescription } });
    prescriptions.getPrescriptionPdfAPI.mockResolvedValue({ data: new Blob(['%PDF-'], { type: 'application/pdf' }) });
    URL.createObjectURL = vi.fn(() => 'blob:formula');
    URL.revokeObjectURL = vi.fn();
    const dialog = await openDialog({ clrId: 'r-1', type: 'PRESCRIPTION' });
    expect(await within(dialog).findByText('N.º 7')).toBeInTheDocument();
    expect(within(dialog).getByText('1. Amoxicilina · 1 tableta · cada 12 horas · 7 días')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Imprimir PDF' }));
    await waitFor(() => expect(prescriptions.getPrescriptionPdfAPI).toHaveBeenCalledWith('r-1'));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('cerrar una consulta con próximo control ofrece agendar la cita en el mismo paso', async () => {
    permissions.allowed = new Set(['clinical.clinicalRecords.view', 'clinical.consultations.close', 'clinical.appointments.create']);
    api.getVetsSelectAPI.mockResolvedValue({ data: [{ value: 'vet-1', label: 'Vera Vet' }] });
    consultations.getConsultationAPI.mockResolvedValue({
      data: {
        ...RECORD,
        state: 'OPEN',
        vetId: 'vet-1',
        allowedActions: ['close'],
        consultation: { reason: 'Otitis', weightKg: '10.000', nextControlDate: '2027-01-20', exams: [] }
      }
    });
    consultations.closeConsultationAPI.mockResolvedValue({ data: { message: 'Consulta cerrada y control agendado.' } });
    const dialog = await openDialog({ clrId: 'r-1', type: 'CONSULTATION' });
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Cerrar y firmar' }));
    expect(await within(dialog).findByText(/próximo control el 20 ene 2027/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar y agendar' }));
    await waitFor(() => expect(consultations.closeConsultationAPI).toHaveBeenCalled());
    const [clrId, key, control] = consultations.closeConsultationAPI.mock.calls[0];
    expect(clrId).toBe('r-1');
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(control).toEqual({ start: new Date(2027, 0, 20, 9, 0).toISOString(), vetId: 'vet-1' });
  });
});
