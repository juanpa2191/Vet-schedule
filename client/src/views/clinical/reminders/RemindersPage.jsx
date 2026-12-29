// Recordatorios al propietario (ADR-0018, decisión 11): lo que salió, lo que sale y lo que no salió, con
// el motivo. Reenviar un fallido y no enviar un pendiente (Administrador y Auxiliar); "Revisar ahora" corre
// la misma revisión que la tarea de cada 15 minutos (Administrador). Mientras no se elija el servicio de
// envío, los mensajes salen por el canal simulado.
import { useCallback, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Button, Chip, Stack } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import ReplayIcon from '@mui/icons-material/Replay';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { paginationRemindersAPI, resendReminderAPI, runRemindersNowAPI, skipReminderAPI } from 'api/requests/remindersApi';
import useCanDo from 'hooks/useCanDo';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import { fDateTime } from 'utils/formatDate';
import { green, quiet, red, yellow } from 'utils/signal';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ReminderMessageDialog from './components/ReminderMessageDialog';
import { CHANNEL_LABELS, CHANNEL_OPTIONS, STATE_COLORS, STATE_LABELS, STATE_OPTIONS, TYPE_LABELS, TYPE_OPTIONS } from './remindersTerms';

const FILTER_FIELDS = [
  { key: 'state', column: 'state', label: 'Estado', type: 'select', options: STATE_OPTIONS },
  { key: 'type', column: 'type', label: 'Tipo', type: 'select', options: TYPE_OPTIONS },
  { key: 'channel', column: 'detail', label: 'Canal', type: 'select', options: CHANNEL_OPTIONS },
  { key: 'dateFrom', column: 'scheduledAt', label: 'Fecha programada desde', short: 'Desde', type: 'date' },
  { key: 'dateTo', column: 'scheduledAt', label: 'Fecha programada hasta', short: 'Hasta', type: 'date' }
];

const detailOf = (row) => {
  if (row.state === 'SENT') return `${CHANNEL_LABELS[row.channel]} · ${row.destination}`;
  if (row.state === 'FAILED') return row.lastError ?? 'Error del servicio';
  if (row.state === 'PENDING') return row.lastError ? `Reintento ${row.attempts} de 3: ${row.lastError}` : 'Sale en la próxima revisión';
  return row.reason ?? '—';
};

const COLUMNS = [
  { field: 'scheduledAt', headerName: 'Programado', mobile: 'caption', render: (row) => fDateTime(row.scheduledAt) },
  { field: 'type', headerName: 'Tipo', render: (row) => TYPE_LABELS[row.type] },
  { field: 'petName', headerName: 'Mascota', mobile: 'title' },
  { field: 'ownerName', headerName: 'Propietario' },
  { field: 'state', headerName: 'Estado', mobile: 'summary', render: (row) => <Chip size="small" color={STATE_COLORS[row.state]} label={STATE_LABELS[row.state]} /> },
  { field: 'detail', headerName: 'Detalle', render: detailOf }
];

const reminderSignal = (row) => {
  if (row.state === 'FAILED') return quiet(red('Fallido'));
  if (row.state === 'PENDING') return quiet(yellow('Pendiente'));
  return green(STATE_LABELS[row.state]);
};

/** El filtro de fecha viaja como dateFrom/dateTo; el servidor lo recibe como from/to. */
const fetchReminders = ({ dateFrom, dateTo, ...params }) => paginationRemindersAPI({ ...params, from: dateFrom, to: dateTo });

export default function RemindersPage() {
  const canDo = useCanDo();
  const filters = useListFilters();
  const list = useServerList(fetchReminders, { filters: filters.applied, defaultSort: 'scheduledAt' });
  const { reload } = list;
  const messageDialog = useRef(null);
  const [running, setRunning] = useState(false);
  const canResend = canDo('clinical.reminders.resend');
  const canSettings = canDo('clinical.reminders.settings');

  const act = useCallback(
    async (call, fallback) => {
      try {
        const { data } = await call();
        showSuccess(data.message);
        reload();
      } catch (err) {
        showError(apiErrorMessage(err, fallback));
      }
    },
    [reload]
  );

  const actions = useCallback(
    (row) => [
      { label: 'Ver mensaje', icon: <VisibilityIcon fontSize="small" />, tone: 'info', hidden: !row.message, onClick: () => messageDialog.current.open(row) },
      {
        label: 'Reenviar',
        icon: <ReplayIcon fontSize="small" />,
        tone: 'primary',
        hidden: !canResend || row.state !== 'FAILED' || row.resent,
        onClick: () => act(() => resendReminderAPI(row.remId), 'No se pudo reenviar el recordatorio.')
      },
      {
        label: 'No enviar',
        icon: <BlockIcon fontSize="small" />,
        tone: 'error',
        hidden: !canResend || row.state !== 'PENDING',
        confirm: { title: `¿No enviar el recordatorio de ${row.petName}?`, confirmText: 'No enviar', tone: 'danger' },
        onClick: () => act(() => skipReminderAPI(row.remId), 'No se pudo cancelar el recordatorio.')
      }
    ],
    [act, canResend]
  );

  const runNow = async () => {
    setRunning(true);
    try {
      const { data } = await runRemindersNowAPI();
      showSuccess(data.message);
      reload();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo revisar los recordatorios.'));
    } finally {
      setRunning(false);
    }
  };

  const headerActions = canSettings && (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <Button variant="outlined" component={RouterLink} to="/admin/clinicSettings">
        Configurar
      </Button>
      <Button variant="contained" startIcon={<NotificationsActiveIcon />} onClick={runNow} disabled={running}>
        Revisar ahora
      </Button>
    </Stack>
  );

  return (
    <MainCard
      hideTitleOnMobile
      icon={NotificationsActiveIcon}
      title="Recordatorios"
      description="Avisos de citas y próximas vacunas a los propietarios, solo por los canales que autorizaron."
      actions={headerActions}
    >
      <Alert severity="info" sx={{ mb: 2 }}>
        Los mensajes salen por un envío simulado mientras se elige el servicio de correo o WhatsApp: se guardan aquí pero no llegan al propietario.
      </Alert>
      <Stack direction="row" sx={{ mb: 1 }}>
        <FilterButton fields={FILTER_FIELDS} filters={filters} />
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="remId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={reminderSignal}
        filterFields={FILTER_FIELDS}
        filters={filters}
        emptyMessage={filters.activeCount > 0 ? 'Ningún recordatorio coincide con los filtros.' : 'Todavía no hay recordatorios.'}
      />
      <ReminderMessageDialog ref={messageDialog} />
    </MainCard>
  );
}
