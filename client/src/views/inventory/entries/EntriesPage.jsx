// Entradas de compra del inventario (ADR-0016, decisión 5): listado con filtros, nueva entrada con
// varias líneas, detalle y anulación con motivo. Las entradas no se editan: se anulan y se registran
// de nuevo, para que el historial de cada lote siga cuadrando.
import { useCallback, useMemo, useRef } from 'react';
import { Button, Chip, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { paginationEntriesAPI } from 'api/requests/stockMovementsApi';
import useCanDo from 'hooks/useCanDo';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import LastModifiedCell from 'ui-component/extended/LastModifiedCell';
import { fDateOnly } from 'utils/formatDate';
import { complete, green, red } from 'utils/signal';
import EntryDialog from './components/EntryDialog';
import EntryDetailDialog from './components/EntryDetailDialog';
import ImportDialog from './components/ImportDialog';
import { ENTRY_STATE_OPTIONS, entryStateLabel } from '../inventoryTerms';

const FILTER_FIELDS = [
  { key: 'search', column: 'supplier', label: 'Proveedor o factura', type: 'text' },
  { key: 'state', column: 'state', label: 'Estado', type: 'select', options: ENTRY_STATE_OPTIONS },
  { key: 'dateFrom', column: 'date', label: 'Fecha desde', short: 'Desde', type: 'date' },
  { key: 'dateTo', column: 'date', label: 'Fecha hasta', short: 'Hasta', type: 'date' }
];

const COLUMNS = [
  { field: 'date', headerName: 'Fecha', mobile: 'summary', render: (row) => fDateOnly(row.date) },
  { field: 'supplier', headerName: 'Proveedor', mobile: 'title' },
  {
    field: 'invoiceNumber',
    headerName: 'Factura',
    mobile: 'caption',
    render: (row) => row.invoiceNumber || '—',
    renderMobile: (row) => (row.invoiceNumber ? `Factura ${row.invoiceNumber}` : null)
  },
  { field: 'linesCount', headerName: 'Productos', align: 'right' },
  {
    field: 'state',
    headerName: 'Estado',
    mobile: 'badge',
    render: (row) => <Chip size="small" color={row.state === 'ACTIVE' ? 'success' : 'default'} label={entryStateLabel(row.state)} />
  },
  { field: 'createdAt', headerName: 'Registrada', mobile: 'footer', render: (row) => <LastModifiedCell name={row.createdByName} date={row.createdAt} /> }
];

const entrySignal = (row) => (row.state === 'VOIDED' ? complete(red('Anulada')) : green('Vigente'));

/** El filtro de fecha viaja como dateFrom/dateTo; el servidor lo recibe como from/to. */
const fetchEntries = ({ dateFrom, dateTo, ...params }) => paginationEntriesAPI({ ...params, from: dateFrom, to: dateTo });

export default function EntriesPage() {
  const canDo = useCanDo();
  const dialog = useRef(null);
  const detail = useRef(null);
  const importDialog = useRef(null);
  const filters = useListFilters();
  const list = useServerList(fetchEntries, { filters: filters.applied, defaultSort: 'date' });
  const { reload } = list;

  const actions = useCallback(
    (row) => [
      { label: 'Ver detalle', icon: <VisibilityIcon fontSize="small" />, tone: 'info', onClick: () => detail.current.open(row, reload) }
    ],
    [reload]
  );

  const canCreate = canDo('inventory.entries.create');
  const canImport = canDo('inventory.entries.import');
  const hasFilters = filters.activeCount > 0;
  const createButton = useMemo(
    () =>
      canCreate && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => dialog.current.open()}>
          Nueva entrada
        </Button>
      ),
    [canCreate]
  );
  const headerActions = (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {canImport && (
        <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={() => importDialog.current.open()}>
          Cargar desde Excel
        </Button>
      )}
      {createButton}
    </Stack>
  );

  return (
    <MainCard
      hideTitleOnMobile
      icon={LocalShippingIcon}
      title="Entradas"
      description="Compras recibidas, con su proveedor, lotes y vencimientos."
      actions={headerActions}
    >
      <Stack direction="row" sx={{ mb: 1 }}>
        <FilterButton fields={FILTER_FIELDS} filters={filters} />
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="senId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={entrySignal}
        filterFields={FILTER_FIELDS}
        filters={filters}
        emptyMessage={hasFilters ? 'Ninguna entrada coincide con los filtros.' : 'Todavía no hay entradas.'}
        emptyAction={!hasFilters && createButton}
      />
      <EntryDialog ref={dialog} onSaved={reload} />
      <EntryDetailDialog ref={detail} />
      <ImportDialog ref={importDialog} onSaved={reload} />
    </MainCard>
  );
}
