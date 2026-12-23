import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const products = vi.hoisted(() => ({ saveProductAPI: vi.fn(), getProductAPI: vi.fn() }));
const vaccines = vi.hoisted(() => ({ vaccinesApi: { select: vi.fn() } }));
vi.mock('api/requests/productsApi', () => products);
vi.mock('api/requests/vaccinesApi', () => vaccines);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: ProductDialog } = await import('views/inventory/products/components/ProductDialog');

describe('ProductDialog (ADR-0016)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vaccines.vaccinesApi.select.mockResolvedValue({ data: [{ value: 'v-1', label: 'Rabia' }] });
  });

  it('crea un producto sin precio de venta ni stock mínimo (los dos son opcionales)', async () => {
    products.saveProductAPI.mockResolvedValue({ data: { message: 'Producto creado.', prdId: 'prd-1' } });
    const ref = createRef();
    const onSaved = vi.fn();
    renderWithProviders(<ProductDialog ref={ref} onSaved={onSaved} />);
    await act(() => ref.current.newItem());
    const dialog = await screen.findByRole('dialog', { name: 'Nuevo producto' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), 'Amoxicilina 500 mg');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(products.saveProductAPI).toHaveBeenCalled());
    const [body, key] = products.saveProductAPI.mock.calls[0];
    expect(body).toMatchObject({
      name: 'Amoxicilina 500 mg',
      type: 'MEDICATION',
      unit: 'UNIT',
      tracksLots: true,
      minStock: null,
      salePrice: null
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalled();
  });
});
