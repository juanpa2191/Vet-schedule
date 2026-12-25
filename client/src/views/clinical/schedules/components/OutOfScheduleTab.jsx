// Citas que ya no caben en el horario (ADR-0019, decisión 8): agendadas antes de un cambio de horario,
// un cierre o una ausencia. No se mueven solas: se listan para reprogramarlas desde la agenda.
import { useCallback, useEffect, useState } from 'react';
import { Alert, List, ListItem, ListItemText, Stack } from '@mui/material';
import { listOutOfScheduleAPI } from 'api/requests/schedulesApi';
import EmptyState from 'ui-component/display/EmptyState';
import ErrorState from 'ui-component/display/ErrorState';
import Loader from 'ui-component/extended/Loader';
import { fDateTime } from 'utils/formatDate';
import { apiErrorMessage } from 'services/ToastService';

export default function OutOfScheduleTab() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const { data } = await listOutOfScheduleAPI();
      setRows(data);
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudieron revisar las citas.'));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status === 'loading') return <Loader />;
  if (status === 'error') return <ErrorState message={error} onRetry={load} />;
  if (rows.length === 0) return <EmptyState title="Todas las citas caben en el horario" description="Aquí aparecen las citas próximas que un cambio de horario, un cierre o una ausencia dejó por fuera." />;

  return (
    <Stack spacing={2}>
      <Alert severity="info">Estas citas no caben en el horario actual. Reprográmalas o cancélalas desde la agenda.</Alert>
      <List disablePadding>
        {rows.map((row) => (
          <ListItem key={row.aptId} divider>
            <ListItemText primary={`${fDateTime(row.start)} · ${row.petName ?? 'Mascota'} · ${row.vetName}`} secondary={row.problem} />
          </ListItem>
        ))}
      </List>
    </Stack>
  );
}
