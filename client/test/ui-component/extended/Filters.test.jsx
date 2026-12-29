import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import useListFilters from 'hooks/useListFilters';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import { renderWithProviders } from '../../helpers/render';
import { setViewport } from '../../helpers/viewport';

const FIELDS = [
  { key: 'name', column: 'name', label: 'Nombre', type: 'text' },
  { key: 'total', column: 'total', label: 'Total', type: 'amount' },
  { key: 'city', column: 'city', label: 'Ciudad', type: 'select', options: [{ value: 7, label: 'Bogotá' }] }
];

function Harness() {
  const filters = useListFilters();
  return (
    <>
      <FilterButton fields={FIELDS} filters={filters} />
      <output data-testid="applied">{JSON.stringify(filters.applied)}</output>
    </>
  );
}

const applied = () => JSON.parse(screen.getByTestId('applied').textContent);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Filtros en el teléfono (DEC-051)', () => {
  beforeEach(() => setViewport(390));

  it('lo escrito no se aplica hasta "Filtrar"', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Filtrar por Nombre' }), ' ana ');
    await userEvent.type(screen.getByRole('textbox', { name: 'Filtrar por Total' }), '1x8');
    await wait(400);
    expect(applied()).toEqual({});
    await userEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(applied()).toEqual({ name: 'ana', total: '18' }));
  });

  it('al cerrar sin filtrar queda como estaba', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Filtrar por Nombre' }), 'ana');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await wait(400);
    expect(applied()).toEqual({});
  });

  it('el desplegable busca sin tildes y guarda el valor', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Filtrar por Ciudad' }), 'bogota');
    await userEvent.click(await screen.findByRole('option', { name: 'Bogotá' }));
    await userEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(applied()).toEqual({ city: 7 }));
  });
});

describe('Filtros en pantalla grande', () => {
  it('el botón no aparece: los filtros van en el encabezado de la tabla', () => {
    setViewport(1440);
    renderWithProviders(<Harness />);
    expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument();
  });
});

describe('Limpiar filtros en la tabla (DEC-051)', () => {
  const COLUMNS = [
    { field: 'name', headerName: 'Nombre' },
    { field: 'city', headerName: 'Ciudad' }
  ];
  const filtersWith = () => ({ values: { name: 'ana' }, activeCount: 1, setValue: vi.fn(), clear: vi.fn() });
  const renderTable = (filters, props = {}) =>
    renderWithProviders(
      <DataTable
        columns={COLUMNS}
        rows={[]}
        rowKey="id"
        total={0}
        page={0}
        rowsPerPage={10}
        onPageChange={() => {}}
        onRowsPerPageChange={() => {}}
        filterFields={FIELDS}
        filters={filters}
        {...props}
      />
    );

  beforeEach(() => setViewport(1440));

  it.each([
    ['sin acciones, al final de la última columna', {}],
    ['con acciones, en su columna', { actions: () => [] }]
  ])('hay un solo botón: %s', async (_case, props) => {
    const filters = filtersWith();
    renderTable(filters, props);
    const buttons = screen.getAllByRole('button', { name: 'Limpiar filtros' });
    expect(buttons).toHaveLength(1);
    const cell = buttons[0].closest('td');
    expect(cell).toBe(cell.parentElement.lastElementChild);
    await userEvent.click(buttons[0]);
    expect(filters.clear).toHaveBeenCalledTimes(1);
  });
});
