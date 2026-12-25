// Festivos de Colombia del año (ADR-0019, decisión 3): los calcula el servidor (fijos, los que pasan al
// lunes y los que dependen de la Pascua). Ese día la clínica cierra, salvo que tenga tramo de festivos.
import { useCallback, useEffect, useState } from 'react';
import { List, ListItem, ListItemText, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { getHolidaysAPI } from 'api/requests/schedulesApi';
import ErrorState from 'ui-component/display/ErrorState';
import Loader from 'ui-component/extended/Loader';
import { fDateOnly } from 'utils/formatDate';
import { apiErrorMessage } from 'services/ToastService';

const THIS_YEAR = new Date().getFullYear();

export default function HolidaysTab() {
  const [year, setYear] = useState(THIS_YEAR);
  const [holidays, setHolidays] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const { data } = await getHolidaysAPI(year);
      setHolidays(data);
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudieron cargar los festivos.'));
      setStatus('error');
    }
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Stack spacing={2}>
      <ToggleButtonGroup exclusive value={year} onChange={(_event, next) => next && setYear(next)} aria-label="Año" size="small">
        {[THIS_YEAR, THIS_YEAR + 1].map((value) => (
          <ToggleButton key={value} value={value} sx={{ minWidth: 72, minHeight: 44 }}>
            {value}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {status === 'loading' && <Loader />}
      {status === 'error' && <ErrorState message={error} onRetry={load} />}
      {status === 'ready' && (
        <List disablePadding aria-label={`Festivos de ${year}`}>
          {holidays.map((holiday) => (
            <ListItem key={holiday.date} divider>
              <ListItemText primary={holiday.name} secondary={fDateOnly(holiday.date)} />
            </ListItem>
          ))}
        </List>
      )}
    </Stack>
  );
}
