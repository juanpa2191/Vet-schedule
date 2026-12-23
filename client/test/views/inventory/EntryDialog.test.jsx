import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const products = vi.hoisted(() => ({ getProductsSelectAPI: vi.fn() }));
const movements = vi.hoisted(() => ({ createEntryAPI: vi.fn() }));
vi.mock('api/requests/productsApi', () => products);
vi.mock('api/requests/stockMovementsApi', () => movements);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: EntryDialog } = await import('views/inventory/entries/components/EntryDialog');

const OPTIONS = [
  { value: 'prd-vac', label: 'Nobivac Rabia', unit: 'DOSE', type: 'VACCINE', tracksLots: true },
  { value: 'prd-food', label: 'Concentrado 2 kg', unit: 'UNIT', type: 'RETAIL', tracksLots: false }
];

const setup = async () => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<EntryDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open());
  const dialog = await screen.findByRole('dialog', { name: 'Nueva entrada' });
  return { dialog, onSaved };
};

const chooseProduct = async (dialog, name) => {
  await userEvent.click(within(dialog).getByRole('combobox', { name: 'Producto' }));
  await userEvent.click(await screen.findByRole('option', { name }));
};

describe('EntryDialog (ADR-0016)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    products.getProductsSelectAPI.mockResolvedValue({ data: OPTIONS });
  });

  it('un producto con lotes exige el lote y el vencimiento', async () => {
    const { dialog } = await setup();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Proveedor' }), 'Distribuciones Vet');
    await chooseProduct(dialog, 'Nobivac Rabia');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Cantidad/ }), '10');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar entrada' }));
    expect(await within(dialog).findByText(/Falta el lote\./)).toBeInTheDocument();
    expect(within(dialog).getByText('Falta el vencimiento.')).toBeInTheDocument();
    expect(movements.createEntryAPI).not.toHaveBeenCalled();
  });

  it('un producto de venta entra sin lote; cantidades y costo como texto, con clave de idempotencia', async () => {
    movements.createEntryAPI.mockResolvedValue({ data: { message: 'Entrada registrada.', senId: 'sen-1' } });
    const { dialog, onSaved } = await setup();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Proveedor' }), 'Distribuciones Vet');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Número de factura (opcional)' }), 'FE-120');
    await chooseProduct(dialog, 'Concentrado 2 kg');
    expect(within(dialog).getByRole('textbox', { name: 'Lote' })).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Cantidad/ }), '2,5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar entrada' }));
    await waitFor(() => expect(movements.createEntryAPI).toHaveBeenCalled());
    const [body, key] = movements.createEntryAPI.mock.calls[0];
    expect(body).toMatchObject({
      supplier: 'Distribuciones Vet',
      invoiceNumber: 'FE-120',
      supplierTaxId: null,
      lines: [{ prdId: 'prd-food', lotNumber: null, expiryDate: null, quantity: '2.5', unitCost: null }]
    });
    expect(body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalled();
  });
});
