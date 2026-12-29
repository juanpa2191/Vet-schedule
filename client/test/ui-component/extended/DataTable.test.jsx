import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmProvider } from 'contexts/ConfirmContext';
import DataTable from 'ui-component/extended/DataTable';
import { green, yellow } from 'utils/signal';
import { renderWithProviders } from '../../helpers/render';
import { setViewport } from '../../helpers/viewport';

const COLUMNS = [
  { field: 'name', headerName: 'Nombre', mobile: 'title' },
  { field: 'total', headerName: 'Total', mobile: 'summary' },
  { field: 'date', headerName: 'Fecha', mobile: 'caption' },
  { field: 'city', headerName: 'Ciudad' },
  { field: 'code', headerName: 'Código interno', mobile: 'hidden' },
  { field: 'phone', headerName: 'Teléfono', desktop: false }
];
const ROWS = [
  { id: 1, name: 'Ana', total: '$ 10', date: '1 ene 2026', city: 'Cali', code: 'X-1', phone: '300' },
  { id: 2, name: 'Luis', total: '$ 20', date: '2 ene 2026', city: '', code: 'X-2', phone: null }
];
const ACTIONS = () => [{ label: 'Editar', onClick: vi.fn() }];

const renderTable = (props) =>
  renderWithProviders(
    <ConfirmProvider>
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey="id"
        total={2}
        page={0}
        rowsPerPage={10}
        onPageChange={vi.fn()}
        onRowsPerPageChange={vi.fn()}
        {...props}
      />
    </ConfirmProvider>
  );

describe('DataTable en el teléfono (DEC-040, DEC-053)', () => {
  beforeEach(() => setViewport(390));

  it('muestra solo título, resumen y línea pequeña; lo demás sale en "Ver detalle"', async () => {
    renderTable();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('$ 10')).toBeInTheDocument();
    expect(screen.getByText('1 ene 2026')).toBeInTheDocument();
    expect(screen.queryByText('Cali')).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Ver detalle' })[0]);
    expect(screen.getByText('Cali')).toBeInTheDocument();
    expect(screen.queryByText('X-1')).not.toBeInTheDocument();
  });

  it('un dato vacío no ocupa lugar en el detalle', async () => {
    renderTable();
    await userEvent.click(screen.getAllByRole('button', { name: 'Ver detalle' })[1]);
    expect(screen.queryByText('Ciudad')).not.toBeInTheDocument();
  });

  it('semáforo: la etiqueta se ve en amarillo; en verde queda solo para el lector de pantalla', () => {
    renderTable({ signal: (row) => (row.id === 1 ? green('Al día') : yellow('Por vencer')) });
    expect(screen.getByText('Por vencer').closest('.MuiChip-root')).not.toBeNull();
    expect(screen.getByText('Al día').closest('.MuiChip-root')).toBeNull();
  });

  it('las acciones van siempre en el menú ⋮ y no se ofrece "Filas por página"', () => {
    renderTable({ actions: ACTIONS });
    expect(screen.getAllByRole('button', { name: 'Acciones' })).toHaveLength(2);
    expect(screen.queryByText('Filas por página')).not.toBeInTheDocument();
  });
});

describe('DataTable en pantalla grande', () => {
  beforeEach(() => setViewport(1440));

  it('muestra la tabla sin las columnas que son solo del teléfono', () => {
    renderTable();
    const table = within(screen.getByRole('table'));
    expect(table.getByText('Cali')).toBeInTheDocument();
    expect(table.getByText('X-1')).toBeInTheDocument();
    expect(table.queryByText('Teléfono')).not.toBeInTheDocument();
  });

  it('lleva los filtros en el encabezado, y "Limpiar" los borra (DEC-051)', async () => {
    const filters = { values: {}, activeCount: 1, setValue: vi.fn(), clear: vi.fn() };
    renderTable({ actions: ACTIONS, filters, filterFields: [{ key: 'name', column: 'name', label: 'Nombre', type: 'text' }] });
    await userEvent.type(screen.getByRole('textbox', { name: 'Filtrar por Nombre' }), 'a');
    expect(filters.setValue).toHaveBeenCalledWith('name', 'a');
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(filters.clear).toHaveBeenCalled();
  });

  it('el detalle desplegable se monta al abrir la fila', async () => {
    renderTable({ renderExpanded: (row) => <p>Detalle de {row.name}</p>, expandLabel: 'detalle' });
    expect(screen.queryByText('Detalle de Ana')).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Ver detalle' })[0]);
    expect(screen.getByText('Detalle de Ana')).toBeInTheDocument();
  });
});
