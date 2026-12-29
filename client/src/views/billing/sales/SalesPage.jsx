// Ventas (ADR-0017): listado con filtros, nueva venta (borrador), detalle, cobro con varios medios, recibo
// y notas crédito. Una venta pagada no se edita: se corrige con una nota crédito. Desde la ficha de la
// mascota o una cita atendida se llega con ?ownId=&petId= y se abre la venta con ese comprador.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Chip, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { getSaleAPI, paginationSalesAPI } from 'api/requests/salesApi';
import useCanDo from 'hooks/useCanDo';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import LastModifiedCell from 'ui-component/extended/LastModifiedCell';
import { fMoneyText } from 'utils/formatNumber';
import { green, red, yellow } from 'utils/signal';
import { apiErrorMessage, showError } from 'services/ToastService';
import CreditNoteDialog from './components/CreditNoteDialog';
import PaymentDialog from './components/PaymentDialog';
import SaleDetailDialog from './components/SaleDetailDialog';
import SaleDialog from './components/SaleDialog';
import { DOCUMENT_STATUS, SALE_STATE_OPTIONS, saleStateColor, saleStateLabel } from '../billingTerms';

const FILTER_FIELDS = [
  { key: 'search', column: 'buyerName', label: 'Propietario, mascota o número', type: 'text' },
  { key: 'state', column: 'state', label: 'Estado', type: 'select', options: SALE_STATE_OPTIONS },
  { key: 'dateFrom', column: 'createdAt', label: 'Fecha desde', short: 'Desde', type: 'date' },
  { key: 'dateTo', column: 'createdAt', label: 'Fecha hasta', short: 'Hasta', type: 'date' }
];

const COLUMNS = [
  { field: 'number', headerName: 'Número', mobile: 'caption', render: (row) => row.number ?? '—' },
  { field: 'buyerName', headerName: 'Comprador', mobile: 'title', render: (row) => [row.buyerName, row.petName].filter(Boolean).join(' · ') },
  { field: 'total', headerName: 'Total', align: 'right', mobile: 'summary', render: (row) => fMoneyText(row.total) },
  {
    field: 'state',
    headerName: 'Estado',
    mobile: 'badge',
    render: (row) => (
      <Stack direction="row" spacing={0.5}>
        <Chip size="small" color={saleStateColor(row.state)} label={saleStateLabel(row.state)} />
        {row.documentStatus && row.documentStatus !== 'ACCEPTED' && (
          <Chip size="small" variant="outlined" color={DOCUMENT_STATUS[row.documentStatus]?.color} label={DOCUMENT_STATUS[row.documentStatus]?.label} />
        )}
      </Stack>
    )
  },
  { field: 'createdAt', headerName: 'Registrada', mobile: 'footer', render: (row) => <LastModifiedCell name={row.createdByName} date={row.paidAt ?? row.createdAt} /> }
];

const saleSignal = (row) => {
  if (row.state === 'OPEN') return yellow('Abierta');
  if (row.state === 'DISCARDED') return red('Descartada');
  return green('Pagada');
};

const fetchSales = ({ dateFrom, dateTo, ...params }) => paginationSalesAPI({ ...params, from: dateFrom, to: dateTo });

export default function SalesPage() {
  const canDo = useCanDo();
  const [params, setParams] = useSearchParams();
  const saleDialog = useRef(null);
  const detail = useRef(null);
  const payment = useRef(null);
  const creditNote = useRef(null);
  const filters = useListFilters();
  const list = useServerList(fetchSales, { filters: filters.applied, defaultSort: 'createdAt' });
  const { reload } = list;
  const canCreate = canDo('billing.sales.create');

  // Llegada desde la ficha de la mascota o una cita: venta nueva con ese comprador.
  useEffect(() => {
    const ownId = params.get('ownId');
    if (!ownId || !canCreate) return;
    saleDialog.current.newItem({ buyerType: 'OWNER', ownId, petId: params.get('petId') || null });
    setParams({}, { replace: true });
  }, [params, setParams, canCreate]);

  const openCharge = useCallback(async (salId) => {
    try {
      const { data } = await getSaleAPI(salId);
      payment.current.open(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la venta.'));
    }
  }, []);

  const onSaved = useCallback(
    (salId, { charge }) => {
      reload();
      if (charge) openCharge(salId);
      else detail.current.open({ salId });
    },
    [reload, openCharge]
  );

  const onPaid = useCallback(
    (salId) => {
      reload();
      detail.current.open({ salId });
    },
    [reload]
  );

  const actions = useCallback((row) => [{ label: 'Ver detalle', icon: <VisibilityIcon fontSize="small" />, tone: 'info', onClick: () => detail.current.open(row) }], []);

  const createButton = useMemo(
    () =>
      canCreate && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => saleDialog.current.newItem()}>
          Nueva venta
        </Button>
      ),
    [canCreate]
  );
  const hasFilters = filters.activeCount > 0;

  return (
    <MainCard icon={ReceiptLongIcon} title="Ventas" description="Cobros de servicios y productos, recibos, facturas y notas crédito." actions={createButton} hideTitleOnMobile>
      <Stack direction="row" sx={{ mb: 1 }}>
        <FilterButton fields={FILTER_FIELDS} filters={filters} />
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="salId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={saleSignal}
        filterFields={FILTER_FIELDS}
        filters={filters}
        emptyMessage={hasFilters ? 'Ninguna venta coincide con los filtros.' : 'Todavía no hay ventas.'}
        emptyAction={!hasFilters && createButton}
      />
      <SaleDialog ref={saleDialog} onSaved={onSaved} />
      <SaleDetailDialog
        ref={detail}
        onCharge={(sale) => payment.current.open(sale)}
        onEdit={(sale) => saleDialog.current.editItem(sale)}
        onCreditNote={(sale) => creditNote.current.open(sale)}
        onChanged={reload}
      />
      <PaymentDialog ref={payment} onPaid={onPaid} />
      <CreditNoteDialog
        ref={creditNote}
        onSaved={() => {
          reload();
          detail.current.reload();
        }}
      />
    </MainCard>
  );
}
