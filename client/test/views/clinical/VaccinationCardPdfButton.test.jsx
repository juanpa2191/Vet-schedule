import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ getVaccinationCardPdfAPI: vi.fn() }));
const permissions = vi.hoisted(() => ({ allowed: new Set() }));
const download = vi.hoisted(() => ({ downloadBlob: vi.fn(), blobErrorMessage: vi.fn(async (_err, fallback) => fallback) }));
const toast = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('api/requests/vaccinationsApi', () => api);
vi.mock('hooks/useCanDo', () => ({ default: () => (path) => permissions.allowed.has(path) }));
vi.mock('utils/download', () => download);
vi.mock('services/ToastService', () => toast);

const { default: VaccinationCardPdfButton } = await import('views/clinical/vaccinations/components/VaccinationCardPdfButton');

const PET = { petId: 'pet-1', recordNumber: 12, name: 'Toby' };

describe('VaccinationCardPdfButton (ADR-0011, decisión 6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.allowed = new Set(['clinical.vaccinations.printCard']);
  });

  it('sin el permiso no se muestra', () => {
    permissions.allowed = new Set(['clinical.vaccinations.view']);
    renderWithProviders(<VaccinationCardPdfButton pet={PET} />);
    expect(screen.queryByRole('button', { name: 'Carnet en PDF' })).not.toBeInTheDocument();
  });

  it('descarga el PDF con el nombre que manda el servidor', async () => {
    const blob = new Blob(['%PDF-1.3'], { type: 'application/pdf' });
    api.getVaccinationCardPdfAPI.mockResolvedValue({ data: blob, headers: { 'content-disposition': 'attachment; filename="carnet-12-toby.pdf"' } });
    renderWithProviders(<VaccinationCardPdfButton pet={PET} />);
    await userEvent.click(screen.getByRole('button', { name: 'Carnet en PDF' }));
    await waitFor(() => expect(download.downloadBlob).toHaveBeenCalledWith(blob, 'carnet-12-toby.pdf'));
    expect(api.getVaccinationCardPdfAPI).toHaveBeenCalledWith('pet-1');
  });

  it('sin encabezado usa el número de historia; si falla muestra el error', async () => {
    api.getVaccinationCardPdfAPI.mockResolvedValueOnce({ data: new Blob(['%PDF']), headers: {} });
    renderWithProviders(<VaccinationCardPdfButton pet={PET} />);
    await userEvent.click(screen.getByRole('button', { name: 'Carnet en PDF' }));
    await waitFor(() => expect(download.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'carnet-12.pdf'));

    api.getVaccinationCardPdfAPI.mockRejectedValueOnce(new Error('404'));
    await userEvent.click(screen.getByRole('button', { name: 'Carnet en PDF' }));
    await waitFor(() => expect(toast.showError).toHaveBeenCalledWith('No se pudo generar el carnet en PDF.'));
  });
});
