import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const movements = vi.hoisted(() => ({ createExitAPI: vi.fn(), createAdjustmentAPI: vi.fn() }));
vi.mock('api/requests/stockMovementsApi', () => movements);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: StockMovementDialog } = await import('views/inventory/products/components/StockMovementDialog');

const PRODUCT = {
  prdId: 'prd-1',
  name: 'Amoxicilina 500 mg',
  unit: 'TABLET',
  lots: [
    { pltId: 'lot-old', number: 'V0', stock: '4.00', expiryDate: '2026-01-10', expired: true, isDefault: false },
    { pltId: 'lot-empty', number: 'E0', stock: '0.00', expiryDate: '2027-01-10', expired: false, isDefault: false },
    { pltId: 'lot-a', number: 'A1', stock: '12.00', expiryDate: '2027-02-01', expired: false, isDefault: false }
  ]
};

const setup = async (mode) => {
  const ref = createRef();
  const onSaved = vi.fn();
  renderWithProviders(<StockMovementDialog ref={ref} onSaved={onSaved} />);
  await act(() => ref.current.open({ mode, product: PRODUCT }));
  return { onSaved };
};

describe('StockMovementDialog (ADR-0016)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('una salida propone el primer lote vigente con existencias y deja fuera los vencidos', async () => {
    movements.createExitAPI.mockResolvedValue({ data: { message: 'Salida registrada.' } });
    const { onSaved } = await setup('exit');
    const dialog = await screen.findByRole('dialog', { name: 'Registrar salida' });
    expect(within(dialog).getByRole('combobox', { name: 'Lote' }).value).toContain('Lote A1');
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Lote' }));
    expect(screen.queryByRole('option', { name: /Lote V0/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Cantidad/ }), '1,5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(movements.createExitAPI).toHaveBeenCalled());
    const [body, key] = movements.createExitAPI.mock.calls[0];
    expect(body).toEqual({ prdId: 'prd-1', pltId: 'lot-a', type: 'PATIENT_USE', quantity: '1.5', reason: null });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(onSaved).toHaveBeenCalled();
  });

  it('un ajuste exige el motivo y puede dar de baja un lote vencido', async () => {
    movements.createAdjustmentAPI.mockResolvedValue({ data: { message: 'Ajuste registrado.' } });
    await setup('adjustment');
    const dialog = await screen.findByRole('dialog', { name: 'Ajuste o baja' });
    await userEvent.click(within(dialog).getByRole('radio', { name: /Baja/ }));
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Lote' }));
    await userEvent.click(await screen.findByRole('option', { name: /Lote V0/ }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Cantidad/ }), '4');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar' }));
    expect(await within(dialog).findByText(/Falta el motivo/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Vencido');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(movements.createAdjustmentAPI).toHaveBeenCalled());
    expect(movements.createAdjustmentAPI.mock.calls[0][0]).toEqual({
      prdId: 'prd-1',
      pltId: 'lot-old',
      type: 'WRITE_OFF',
      quantity: '4',
      reason: 'Vencido'
    });
  });
});
