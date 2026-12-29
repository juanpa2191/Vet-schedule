// Historial de movimientos del inventario (ADR-0016, kárdex): cada entrada, salida, vacuna aplicada,
// ajuste o baja, lo más reciente primero. Solo lectura: los movimientos no se editan ni se borran.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import { getProductsSelectAPI } from 'api/requests/productsApi';
import { paginationMovementsAPI } from 'api/requests/stockMovementsApi';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { fQuantity, MOVEMENT_TYPE_LABELS, MOVEMENT_TYPE_OPTIONS, unitLabel } from '../inventoryTerms';

const detailText = (row) =>
  [row.supplier ? `Proveedor: ${row.supplier}` : null, row.petName ? `Paciente: ${row.petName}` : null, row.saleNumber ? `Venta ${row.saleNumber}` : null, row.creditNoteNumber ? `Nota crédito ${row.creditNoteNumber}` : null, row.reason]
    .filter(Boolean)
    .join(' · ');

const COLUMNS = [
  { field: 'createdAt', headerName: 'Fecha', mobile: 'caption', render: (row) => fDateTime(row.createdAt) },
  {
    field: 'productName',
    headerName: 'Producto',
    mobile: 'title',
    render: (row) => (
      <div>
        <Typography variant="body2">{row.productName}</Typography>
        <Typography variant="caption" color="text.secondary">
          {row.lot}
          {row.lotExpiry ? ` · vence ${fDateOnly(row.lotExpiry)}` : ''}
        </Typography>
      </div>
    )
  },
  { field: 'type', headerName: 'Movimiento', render: (row) => MOVEMENT_TYPE_LABELS[row.type] ?? row.type },
  {
    field: 'quantity',
    headerName: 'Cantidad',
    mobile: 'summary',
    align: 'right',
    render: (row) => (
      <Typography variant="body2" color={row.quantity.startsWith('-') ? 'error.main' : 'success.main'}>
        {row.quantity.startsWith('-') ? '' : '+'}
        {fQuantity(row.quantity)} {unitLabel(row.unit)}
      </Typography>
    )
  },
  { field: 'detail', headerName: 'Detalle', render: (row) => detailText(row) || '—' },
  { field: 'createdByName', headerName: 'Registró', render: (row) => row.createdByName || '—' }
];

/** El filtro de fecha viaja como dateFrom/dateTo; el servidor lo recibe como from/to. */
const fetchMovements = ({ dateFrom, dateTo, ...params }) => paginationMovementsAPI({ ...params, from: dateFrom, to: dateTo });

export default function MovementsPage() {
  const [products, setProducts] = useState([]);
  const filters = useListFilters();
  const list = useServerList(fetchMovements, { filters: filters.applied, defaultSort: 'createdAt', rowsPerPage: 25 });

  const loadProducts = useCallback(async () => {
    try {
      const { data } = await getProductsSelectAPI();
      setProducts(data.map(({ value, label }) => ({ value, label })));
    } catch {
      setProducts([]);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const filterFields = useMemo(
    () => [
      { key: 'prdId', column: 'productName', label: 'Producto', type: 'select', options: products },
      { key: 'type', column: 'type', label: 'Movimiento', type: 'select', options: MOVEMENT_TYPE_OPTIONS },
      { key: 'dateFrom', column: 'createdAt', label: 'Fecha desde', short: 'Desde', type: 'date' },
      { key: 'dateTo', column: 'createdAt', label: 'Fecha hasta', short: 'Hasta', type: 'date' }
    ],
    [products]
  );

  return (
    <MainCard icon={SwapVertIcon} title="Movimientos" description="Historial de entradas, salidas, vacunas aplicadas, ajustes y bajas." hideTitleOnMobile>
      <Stack direction="row" sx={{ mb: 1 }}>
        <FilterButton fields={filterFields} filters={filters} />
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="smvId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        filterFields={filterFields}
        filters={filters}
        emptyMessage={filters.activeCount > 0 ? 'Ningún movimiento coincide con los filtros.' : 'Todavía no hay movimientos.'}
      />
    </MainCard>
  );
}
