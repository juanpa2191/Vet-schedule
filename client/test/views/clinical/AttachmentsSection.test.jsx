// Sección de adjuntos (ADR-0020): lista los del registro, sube con Idempotency-Key (la misma en el
// reintento) y refresca, reduce las fotos antes de subir, advierte qué no subir y respeta los permisos.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({
  listAttachmentsAPI: vi.fn(),
  uploadAttachmentAPI: vi.fn(),
  getAttachmentFileAPI: vi.fn(),
  voidAttachmentAPI: vi.fn()
}));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const toast = vi.hoisted(() => ({
  apiErrorMessage: (err, fallback) => err?.response?.data?.message ?? fallback,
  showError: vi.fn(),
  showSuccess: vi.fn()
}));
const resize = vi.hoisted(() => ({ resizeImage: vi.fn(async (file) => file) }));
vi.mock('api/requests/attachmentsApi', () => api);
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('services/ToastService', () => toast);
vi.mock('utils/resizeImage', () => resize);

const { default: AttachmentsSection } = await import('views/clinical/attachments/components/AttachmentsSection');

const ROW = {
  attId: 'a-1',
  petId: 'p-1',
  clrId: 'r-1',
  recordType: 'CONSULTATION',
  category: 'LAB',
  title: 'Hemograma',
  originalName: 'hemo.pdf',
  mime: 'application/pdf',
  state: 'ACTIVE',
  createdAt: '2026-12-21T15:00:00Z'
};
const ALL = ['clinical.attachments.view', 'clinical.attachments.upload', 'clinical.attachments.void'];

const listOf = (results) => ({ data: { results, total: results.length, page: 1, limit: 100, totalPages: 1 } });

beforeEach(() => {
  vi.clearAllMocks();
  permissions.allowed = new Set(ALL);
  api.listAttachmentsAPI.mockResolvedValue(listOf([]));
});

const pickPdf = async () => {
  const pdf = new File(['%PDF-1.4'], 'rx.pdf', { type: 'application/pdf' });
  await userEvent.upload(screen.getByLabelText('Archivo'), pdf);
  return pdf;
};

describe('AttachmentsSection', () => {
  it('sin el permiso de ver no se muestra ni pide nada', () => {
    permissions.allowed = new Set();
    const { container } = renderWithProviders(<AttachmentsSection petId="p-1" clrId="r-1" />);
    expect(container).toBeEmptyDOMElement();
    expect(api.listAttachmentsAPI).not.toHaveBeenCalled();
  });

  it('lista los del registro y muestra la advertencia de datos del propietario', async () => {
    api.listAttachmentsAPI.mockResolvedValue(listOf([ROW]));
    renderWithProviders(<AttachmentsSection petId="p-1" clrId="r-1" />);
    expect(await screen.findByText('Hemograma')).toBeInTheDocument();
    expect(api.listAttachmentsAPI).toHaveBeenCalledWith({ petId: 'p-1', clrId: 'r-1', limit: 100 });
    expect(screen.getByText('No subas documentos de identidad ni datos bancarios del propietario.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anular Hemograma' })).toBeInTheDocument();
  });

  it('sube con la categoría y una Idempotency-Key que se repite en el reintento, y refresca', async () => {
    const onChanged = vi.fn();
    api.uploadAttachmentAPI
      .mockRejectedValueOnce({ response: { status: 503, data: { message: 'Servicio no disponible.' } } })
      .mockResolvedValueOnce({ data: { message: 'Adjunto guardado.', attId: 'a-9' } });
    renderWithProviders(<AttachmentsSection petId="p-1" clrId="r-1" onChanged={onChanged} />);
    await screen.findByText('Todavía no hay archivos');
    const pdf = await pickPdf();
    expect(resize.resizeImage).toHaveBeenCalledWith(pdf, { maxSide: 2048 });
    expect(await screen.findByText(/^rx\.pdf · /)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Subir archivo' }));
    expect(await screen.findByText('Elige la categoría.')).toBeInTheDocument();
    expect(api.uploadAttachmentAPI).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('radio', { name: 'Laboratorio' }));
    await userEvent.type(screen.getByLabelText('Título (opcional)'), '  Hemograma  ');
    await userEvent.click(screen.getByRole('button', { name: 'Subir archivo' }));
    await waitFor(() => expect(toast.showError).toHaveBeenCalledWith('Servicio no disponible.'));
    await userEvent.click(screen.getByRole('button', { name: 'Subir archivo' }));
    await waitFor(() => expect(toast.showSuccess).toHaveBeenCalledWith('Adjunto guardado.'));

    const [first, second] = api.uploadAttachmentAPI.mock.calls;
    expect(first[0]).toEqual({ file: pdf, petId: 'p-1', clrId: 'r-1', category: 'LAB', title: 'Hemograma', takenOn: null });
    expect(first[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(second[1]).toBe(first[1]);
    expect(api.listAttachmentsAPI).toHaveBeenCalledTimes(2);
    expect(onChanged).toHaveBeenCalled();
    expect(screen.getByLabelText('Archivo')).toBeInTheDocument();
  });

  it('sin el permiso de subir ni de anular solo muestra la galería', async () => {
    permissions.allowed = new Set(['clinical.attachments.view']);
    api.listAttachmentsAPI.mockResolvedValue(listOf([ROW]));
    renderWithProviders(<AttachmentsSection petId="p-1" clrId="r-1" />);
    expect(await screen.findByText('Hemograma')).toBeInTheDocument();
    expect(screen.queryByLabelText('Archivo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anular Hemograma' })).not.toBeInTheDocument();
  });

  it('en la ficha (sin registro) dice de qué registro es cada archivo y filtra por categoría', async () => {
    api.listAttachmentsAPI.mockResolvedValue(listOf([{ ...ROW, recordAttendedAt: '2026-12-21T15:00:00Z' }]));
    renderWithProviders(<AttachmentsSection petId="p-1" title="Archivos" />);
    expect(await screen.findByText(/^Consulta del /)).toBeInTheDocument();
    expect(api.listAttachmentsAPI).toHaveBeenCalledWith({ petId: 'p-1', limit: 100 });
    await userEvent.click(screen.getByRole('combobox', { name: 'Filtrar por categoría' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Imagen diagnóstica' }));
    await waitFor(() => expect(api.listAttachmentsAPI).toHaveBeenLastCalledWith({ petId: 'p-1', limit: 100, category: 'IMAGING' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Ver anulados' }));
    await waitFor(() =>
      expect(api.listAttachmentsAPI).toHaveBeenLastCalledWith({ petId: 'p-1', limit: 100, category: 'IMAGING', includeVoided: true })
    );
  });

  it('anular manda el motivo y refresca', async () => {
    api.listAttachmentsAPI.mockResolvedValue(listOf([ROW]));
    api.voidAttachmentAPI.mockResolvedValue({ data: { message: 'Adjunto anulado.' } });
    renderWithProviders(<AttachmentsSection petId="p-1" clrId="r-1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Anular Hemograma' }));
    const box = await screen.findByRole('dialog', { name: '¿Anular "Hemograma"?' });
    await userEvent.type(screen.getByLabelText(/Motivo de la anulación/), 'Es de otra mascota');
    await userEvent.click(screen.getByRole('button', { name: 'Anular' }));
    await waitFor(() => expect(api.voidAttachmentAPI).toHaveBeenCalledWith('a-1', 'Es de otra mascota'));
    expect(toast.showSuccess).toHaveBeenCalledWith('Adjunto anulado.');
    await waitFor(() => expect(box).not.toBeInTheDocument());
  });
});
