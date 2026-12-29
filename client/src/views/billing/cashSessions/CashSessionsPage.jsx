// Caja (ADR-0017, decisión 7): el turno propio (abrir con base, ingresos y egresos, cerrar con arqueo) y el
// historial de turnos. Quien administra la caja ve los de todos y puede cerrar el de otra persona.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Chip, Stack } from '@mui/material';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { getCashSessionPdfAPI, getMyCashSessionAPI, paginationCashSessionsAPI } from 'api/requests/cashSessionsApi';
import useCanDo from 'hooks/useCanDo';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import SubCard from 'ui-component/cards/SubCard';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import Spinner from 'ui-component/display/Spinner';
import { fDateTime } from 'utils/formatDate';
import { fMoneyText } from 'utils/formatNumber';
import { green, quiet, yellow } from 'utils/signal';
import { apiErrorMessage, showError } from 'services/ToastService';
import CashFormDialog from './components/CashFormDialog';
import CashSessionDetailDialog from './components/CashSessionDetailDialog';
import CashSessionSummary from './components/CashSessionSummary';
import { downloadPdf } from '../billingTerms';

const downloadSessionPdf = (session) => downloadPdf(() => getCashSessionPdfAPI(session.cshId), `turno-caja-${String(session.openedAt).slice(0, 10)}.pdf`);

const FILTER_FIELDS = [
  {
    key: 'state',
    column: 'state',
    label: 'Estado',
    type: 'select',
    options: [
      { value: 'OPEN', label: 'Abierto' },
      { value: 'CLOSED', label: 'Cerrado' }
    ]
  },
  { key: 'dateFrom', column: 'openedAt', label: 'Apertura desde', short: 'Desde', type: 'date' },
  { key: 'dateTo', column: 'openedAt', label: 'Apertura hasta', short: 'Hasta', type: 'date' }
];

const COLUMNS = [
  { field: 'openedAt', headerName: 'Apertura', mobile: 'caption', render: (row) => fDateTime(row.openedAt) },
  { field: 'cashierName', headerName: 'Cajero', mobile: 'title' },
  { field: 'openingAmount', headerName: 'Base', align: 'right', render: (row) => fMoneyText(row.openingAmount) },
  { field: 'countedAmount', headerName: 'Contado', align: 'right', render: (row) => (row.countedAmount ? fMoneyText(row.countedAmount) : '—') },
  { field: 'difference', headerName: 'Diferencia', align: 'right', render: (row) => (row.difference ? fMoneyText(row.difference) : '—') },
  {
    field: 'state',
    headerName: 'Estado',
    mobile: 'summary',
    render: (row) => <Chip size="small" color={row.state === 'OPEN' ? 'warning' : 'default'} label={row.state === 'OPEN' ? 'Abierto' : 'Cerrado'} />
  }
];

const sessionSignal = (row) => (row.state === 'OPEN' ? quiet(yellow('Abierto')) : green('Cerrado'));

const fetchSessions = ({ dateFrom, dateTo, ...params }) => paginationCashSessionsAPI({ ...params, from: dateFrom, to: dateTo });

export default function CashSessionsPage() {
  const canDo = useCanDo();
  const canOperate = canDo('billing.cash.operate');
  const canManage = canDo('billing.cash.manage');
  const form = useRef(null);
  const detail = useRef(null);
  const [mine, setMine] = useState({ loading: canOperate, session: null });
  const filters = useListFilters();
  const list = useServerList(fetchSessions, { filters: filters.applied, defaultSort: 'openedAt' });
  const { reload } = list;

  const loadMine = useCallback(async () => {
    if (!canOperate) return;
    try {
      const { data } = await getMyCashSessionAPI();
      setMine({ loading: false, session: data.session });
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar tu turno de caja.'));
      setMine({ loading: false, session: null });
    }
  }, [canOperate]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const refresh = useCallback(() => {
    loadMine();
    reload();
  }, [loadMine, reload]);

  const actions = useCallback(
    (row) => [{ label: 'Ver detalle', icon: <VisibilityIcon fontSize="small" />, tone: 'info', onClick: () => detail.current.open(row, { manage: canManage }) }],
    [canManage]
  );

  const session = mine.session;
  const openButton = useMemo(
    () =>
      canOperate &&
      !mine.loading &&
      !session && (
        <Button variant="contained" startIcon={<PointOfSaleIcon />} onClick={() => form.current.open('open')}>
          Abrir turno
        </Button>
      ),
    [canOperate, mine.loading, session]
  );

  return (
    <MainCard icon={PointOfSaleIcon} title="Caja" description="Tu turno de caja, el arqueo al cerrar y el historial de turnos." actions={openButton} hideTitleOnMobile>
      <Stack spacing={2}>
        {canOperate && mine.loading && <Spinner />}
        {canOperate && !mine.loading && !session && <Alert severity="info">No tienes un turno abierto. Ábrelo con la base en efectivo para poder cobrar.</Alert>}
        {session && (
          <SubCard title={`Mi turno · abierto el ${fDateTime(session.openedAt)}`}>
            <Stack spacing={2}>
              <CashSessionSummary session={session} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'flex-end' }}>
                <Button variant="outlined" onClick={() => downloadSessionPdf(session)}>
                  Corte parcial (PDF)
                </Button>
                <Button variant="outlined" onClick={() => form.current.open('movement', session)}>
                  Ingreso o egreso
                </Button>
                <Button variant="contained" color="warning" onClick={() => form.current.open('close', session)}>
                  Cerrar turno
                </Button>
              </Stack>
            </Stack>
          </SubCard>
        )}
        <Stack direction="row">
          <FilterButton fields={FILTER_FIELDS} filters={filters} />
        </Stack>
        <DataTable
          columns={COLUMNS}
          rows={list.rows}
          rowKey="cshId"
          total={list.total}
          page={list.page}
          rowsPerPage={list.rowsPerPage}
          onPageChange={list.setPage}
          onRowsPerPageChange={list.setRowsPerPage}
          sort={list.sort}
          onSortChange={list.setSort}
          loading={list.loading}
          actions={actions}
          signal={sessionSignal}
          filterFields={FILTER_FIELDS}
          filters={filters}
          emptyMessage={filters.activeCount > 0 ? 'Ningún turno coincide con los filtros.' : 'Todavía no hay turnos de caja.'}
        />
      </Stack>
      <CashFormDialog ref={form} onSaved={refresh} />
      <CashSessionDetailDialog ref={detail} onCloseSession={(target) => form.current.open('close', target, { asManager: true })} />
    </MainCard>
  );
}
