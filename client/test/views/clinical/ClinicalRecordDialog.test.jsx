import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@testing-library/react';
import { AppProviders } from '../../helpers/render';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const api = vi.hoisted(() => ({ getClinicalRecordAPI: vi.fn(), voidClinicalRecordAPI: vi.fn() }));
const consultations = vi.hoisted(() => ({
  getConsultationAPI: vi.fn(),
  closeConsultationAPI: vi.fn(),
  saveConsultationAPI: vi.fn(),
  correctConsultationAPI: vi.fn()
}));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
vi.mock('api/requests/clinicalRecordsApi', () => api);
vi.mock('api/requests/consultationsApi', () => consultations);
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
});
