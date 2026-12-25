// Carga del inventario desde Excel (fase 11, bloque C): la vista previa muestra los errores fila por fila
// y sin errores deja confirmar una sola vez con una clave de idempotencia.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ getImportTemplateAPI: vi.fn(), previewImportAPI: vi.fn(), confirmImportAPI: vi.fn() }));
vi.mock('api/requests/stockMovementsApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (err, fallback) => err?.response?.data?.message ?? fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const toast = await import('services/ToastService');
const { default: ImportDialog } = await import('views/inventory/entries/components/ImportDialog');

const xlsx = () => new File(['PK-contenido'], 'inventario.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
const SUMMARY = { rows: 2, newProducts: 1, existingProducts: 1, units: '15.00' };

const setup = async () => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<ImportDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open());
  return { onSaved, dialog: await screen.findByRole('dialog', { name: 'Cargar inventario desde Excel' }) };
};

describe('ImportDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('con errores los muestra fila por fila y no ofrece cargar', async () => {
    api.previewImportAPI.mockResolvedValue({
      data: { summary: SUMMARY, errorCount: 1, errors: [{ row: 4, column: 'Vencimiento', message: 'la fecha ya pasó.' }], warnings: [], lines: [] }
    });
    const { dialog } = await setup();
    await userEvent.upload(within(dialog).getByLabelText('Archivo de Excel del inventario'), xlsx());
    expect(await within(dialog).findByText('Fila 4, Vencimiento: la fecha ya pasó.')).toBeInTheDocument();
    expect(within(dialog).getByText(/El archivo tiene un error/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Cargar inventario' })).toBeNull();
    expect(api.previewImportAPI.mock.calls[0][0]).toMatch(/^data:.*;base64,/);
  });

  it('sin errores muestra el resumen y carga con el nombre del archivo y una clave', async () => {
    api.previewImportAPI.mockResolvedValue({
      data: {
        summary: SUMMARY,
        errorCount: 0,
        errors: [],
        warnings: [],
        lines: [{ row: 2, name: 'Amoxicilina', presentation: '500 mg', isNew: true, lotNumber: 'A1', expiryDate: '2028-01-31', quantity: '10.00' }]
      }
    });
    api.confirmImportAPI.mockResolvedValue({ data: { message: 'Inventario cargado: 1 producto nuevo y 2 lotes.', senId: 's-1' } });
    const { dialog, onSaved } = await setup();
    await userEvent.upload(within(dialog).getByLabelText('Archivo de Excel del inventario'), xlsx());
    expect(await within(dialog).findByText(/2 lotes · 1 producto nuevo · 1 producto existente · 15.00 unidades/)).toBeInTheDocument();
    expect(within(dialog).getByText('Amoxicilina · 500 mg · 10.00')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cargar inventario' }));
    await waitFor(() => expect(api.confirmImportAPI).toHaveBeenCalled());
    const [content, name, key] = api.confirmImportAPI.mock.calls[0];
    expect(content).toMatch(/^data:/);
    expect(name).toBe('inventario.xlsx');
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(toast.showSuccess).toHaveBeenCalledWith('Inventario cargado: 1 producto nuevo y 2 lotes.');
    expect(onSaved).toHaveBeenCalled();
  });

  it('un archivo que no es .xlsx no se manda', async () => {
    const { dialog } = await setup();
    await userEvent.upload(within(dialog).getByLabelText('Archivo de Excel del inventario'), new File(['a;b'], 'datos.csv', { type: 'text/csv' }), { applyAccept: false });
    expect(toast.showError).toHaveBeenCalledWith('Sube un archivo de Excel .xlsx.');
    expect(api.previewImportAPI).not.toHaveBeenCalled();
  });
});
