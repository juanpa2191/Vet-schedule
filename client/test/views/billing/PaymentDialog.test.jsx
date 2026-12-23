import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../helpers/render';

const api = vi.hoisted(() => ({ confirmSaleAPI: vi.fn() }));
vi.mock('api/requests/salesApi', () => api);
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));

const { default: PaymentDialog } = await import('views/billing/sales/components/PaymentDialog');

describe('PaymentDialog (ADR-0017, decisión 5)', () => {
  it('propone el total y calcula el cambio del efectivo recibido', async () => {
    const ref = createRef();
    renderWithProviders(<PaymentDialog ref={ref} onPaid={vi.fn()} />);
    act(() => ref.current.open({ salId: 's1', number: null, total: '75000.00' }));

    const amount = await screen.findByLabelText(/^Valor/);
    expect(amount).toHaveValue('75.000,00');
    expect(screen.getByText('Cambio: $ 0,00')).toBeInTheDocument();

    await userEvent.clear(amount);
    await userEvent.type(amount, '100000');
    expect(screen.getByText('Cambio: $ 25.000,00')).toBeInTheDocument();
  });
});
