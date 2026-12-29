// Tarjetas del teléfono de los listados (ADR-0024, DEC-053): campos a la vista, semáforo y filtro por fechas.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forwardRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../helpers/render';
import { setViewport } from '../helpers/viewport';
import { ConfirmProvider } from 'contexts/ConfirmContext';

const owners = vi.hoisted(() => ({ paginationOwnersAPI: vi.fn() }));
const sales = vi.hoisted(() => ({ paginationSalesAPI: vi.fn(), getSaleAPI: vi.fn() }));
const products = vi.hoisted(() => ({ paginationProductsAPI: vi.fn() }));
const movements = vi.hoisted(() => ({ paginationEntriesAPI: vi.fn() }));
vi.mock('api/requests/salesApi', () => sales);
vi.mock('api/requests/ownersApi', () => ({
  ownersListApi: { pagination: owners.paginationOwnersAPI, changeStatus: vi.fn(), remove: vi.fn() }
}));
vi.mock('views/clinical/owners/components/OwnerDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/clinical/owners/components/OwnerDetailDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('api/requests/productsApi', () => ({
  productsListApi: { pagination: products.paginationProductsAPI, changeStatus: vi.fn(), remove: vi.fn() }
}));
vi.mock('api/requests/stockMovementsApi', () => movements);
vi.mock('hooks/useCanDo', () => ({ default: () => () => false }));
vi.mock('services/ToastService', () => ({ apiErrorMessage: (_e, fallback) => fallback, showError: vi.fn(), showSuccess: vi.fn() }));
// Los diálogos tienen sus propias pruebas: aquí solo interesa el listado.
vi.mock('views/billing/sales/components/CreditNoteDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/billing/sales/components/PaymentDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/billing/sales/components/SaleDetailDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/billing/sales/components/SaleDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/inventory/products/components/ProductDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/inventory/products/components/ProductDetailDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/inventory/entries/components/EntryDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/inventory/entries/components/EntryDetailDialog', () => ({ default: forwardRef(() => null) }));
vi.mock('views/inventory/entries/components/ImportDialog', () => ({ default: forwardRef(() => null) }));

const { default: OwnersPage } = await import('views/clinical/owners/OwnersPage');
const { default: SalesPage } = await import('views/billing/sales/SalesPage');
const { default: ProductsPage } = await import('views/inventory/products/ProductsPage');
const { default: EntriesPage } = await import('views/inventory/entries/EntriesPage');

const page = (results) => ({ data: { results, total: results.length, statusCounts: {} } });

const open = (ui) =>
  render(
    <AppProviders>
      <ConfirmProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ConfirmProvider>
    </AppProviders>
  );

describe('Listados en el teléfono (ADR-0024)', () => {
  beforeEach(() => {
    setViewport(390);
    vi.clearAllMocks();
  });

  it('propietarios: texto corto en la tarjeta y el completo en "Ver detalle"', async () => {
    owners.paginationOwnersAPI.mockResolvedValue(
      page([
        { ownId: 'o-1', name: 'María Rodríguez', documentType: 'CC', documentNumber: '1', mobile: '300', petsCount: 0, consent: null, staId: 1 }
      ])
    );
    open(<OwnersPage />);
    expect(await screen.findByText('Sin autorización')).toBeInTheDocument();
    expect(screen.queryByText('Sin consentimiento vigente')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver detalle' }));
    expect(screen.getByText('Sin consentimiento vigente')).toBeInTheDocument();
  });

  it('ventas: comprador, total y número a la vista; abierta solo como etiqueta', async () => {
    sales.paginationSalesAPI.mockResolvedValue(
      page([{ salId: 's-1', number: 'R-15', buyerName: 'Olga Ruiz', total: '50000.00', state: 'OPEN', createdAt: '2026-12-29T15:00:00Z' }])
    );
    open(<SalesPage />);
    expect(await screen.findByText('Olga Ruiz')).toBeInTheDocument();
    expect(screen.getByText('R-15')).toBeInTheDocument();
    expect(screen.getByText(/50\.000/)).toBeInTheDocument();
    expect(screen.getByText('Abierta').closest('.MuiChip-root')).toHaveClass('MuiChip-colorWarning');
    expect(screen.getByRole('button', { name: 'Ver detalle' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('productos: un vencido lleva el semáforo rojo para el lector de pantalla', async () => {
    products.paginationProductsAPI.mockResolvedValue(
      page([{ prdId: 'p-1', name: 'Amoxicilina', type: 'MEDICINE', unit: 'UNIT', usableStock: '3', staId: 1, expired: true }])
    );
    open(<ProductsPage />);
    expect(await screen.findByText('Amoxicilina')).toBeInTheDocument();
    // El chip de la columna de alertas y el texto oculto de la franja.
    const texts = screen.getAllByText('Vencido');
    expect(texts).toHaveLength(2);
    expect(texts.filter((node) => !node.closest('.MuiChip-root'))).toHaveLength(1);
  });

  it('entradas: filtrar por fechas llama a la API con from y to', async () => {
    movements.paginationEntriesAPI.mockResolvedValue(page([]));
    open(<EntriesPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    for (const [label, digits] of [
      ['Fecha desde', '01122026'],
      ['Fecha hasta', '15122026']
    ]) {
      const [day] = screen.getByRole('group', { name: label }).querySelectorAll('[role="spinbutton"]');
      await userEvent.click(day);
      await userEvent.keyboard(digits);
    }
    await userEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() =>
      expect(movements.paginationEntriesAPI).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-12-01', to: '2026-12-15' }))
    );
    expect(movements.paginationEntriesAPI.mock.lastCall[0]).not.toHaveProperty('dateFrom');
  });
});
