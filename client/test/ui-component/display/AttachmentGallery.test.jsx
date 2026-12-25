// AttachmentGallery (ADR-0020): vacío, miniatura de imagen pedida con la sesión, PDF con su nombre y
// abierto en una pestaña nueva, visor de la imagen y anular con motivo.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const toast = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('services/ToastService', () => toast);

const { default: AttachmentGallery } = await import('ui-component/display/AttachmentGallery');

const IMAGE = {
  attId: 'a-1',
  title: 'Herida pata',
  originalName: 'herida.jpg',
  mime: 'image/jpeg',
  category: 'PHOTO',
  takenOn: '2026-12-20',
  state: 'ACTIVE'
};
const PDF = {
  attId: 'a-2',
  title: null,
  originalName: 'hemograma.pdf',
  mime: 'application/pdf',
  category: 'LAB',
  createdAt: '2026-12-21T15:00:00Z',
  state: 'ACTIVE'
};
const LABELS = { PHOTO: 'Foto clínica', LAB: 'Laboratorio' };

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:imagen');
  URL.revokeObjectURL = vi.fn();
});

const loadFile = () => vi.fn(async () => ({ data: new Blob(['x'], { type: 'image/jpeg' }) }));

describe('AttachmentGallery', () => {
  it('sin adjuntos muestra el estado vacío', () => {
    renderWithProviders(<AttachmentGallery items={[]} loadFile={vi.fn()} emptyTitle="Todavía no hay archivos" />);
    expect(screen.getByText('Todavía no hay archivos')).toBeInTheDocument();
  });

  it('la imagen se pide con su id y se ve en la miniatura; el PDF muestra su nombre, categoría y fecha', async () => {
    const load = loadFile();
    renderWithProviders(<AttachmentGallery items={[IMAGE, PDF]} loadFile={load} categoryLabels={LABELS} />);
    expect(await screen.findByRole('img', { name: 'Herida pata' })).toHaveAttribute('src', 'blob:imagen');
    expect(load).toHaveBeenCalledWith('a-1');
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByText('hemograma.pdf')).toBeInTheDocument();
    expect(screen.getByText(/^Foto clínica · 20 dic 2026$/)).toBeInTheDocument();
    expect(screen.getByText(/^Laboratorio · /)).toBeInTheDocument();
  });

  it('abre la imagen en el visor y el PDF en una pestaña nueva', async () => {
    const load = loadFile();
    const tab = { opener: 'app', location: { href: '' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    renderWithProviders(<AttachmentGallery items={[IMAGE, PDF]} loadFile={load} categoryLabels={LABELS} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ver Herida pata' }));
    const viewer = await screen.findByRole('dialog', { name: 'Herida pata' });
    expect(await within(viewer).findByRole('img', { name: 'Herida pata' })).toBeInTheDocument();
    await userEvent.click(within(viewer).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'Abrir hemograma.pdf' }));
    await waitFor(() => expect(tab.location.href).toBe('blob:imagen'));
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.opener).toBeNull();
    expect(load).toHaveBeenCalledWith('a-2');
  });

  it('anular pide el motivo y llama a onVoid; sin onVoid no hay botón; un anulado se marca', async () => {
    const onVoid = vi.fn(async () => {});
    const { unmount } = renderWithProviders(<AttachmentGallery items={[PDF]} loadFile={loadFile()} onVoid={onVoid} />);
    await userEvent.click(screen.getByRole('button', { name: 'Anular hemograma.pdf' }));
    const box = await screen.findByRole('dialog', { name: '¿Anular "hemograma.pdf"?' });
    await userEvent.click(within(box).getByRole('button', { name: 'Anular' }));
    expect(await within(box).findByText(/^Falta el motivo\./)).toBeInTheDocument();
    await userEvent.type(within(box).getByLabelText(/Motivo de la anulación/), 'Era de otra mascota');
    await userEvent.click(within(box).getByRole('button', { name: 'Anular' }));
    await waitFor(() => expect(onVoid).toHaveBeenCalledWith(PDF, 'Era de otra mascota'));
    unmount();

    renderWithProviders(<AttachmentGallery items={[{ ...PDF, state: 'VOIDED', voidReason: 'Duplicado' }]} loadFile={loadFile()} />);
    expect(screen.queryByRole('button', { name: /^Anular/ })).not.toBeInTheDocument();
    expect(screen.getByText('Anulado')).toBeInTheDocument();
    expect(screen.getByText('Motivo: Duplicado')).toBeInTheDocument();
  });
});
