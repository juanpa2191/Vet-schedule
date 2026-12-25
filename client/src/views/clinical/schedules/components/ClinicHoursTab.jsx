// Horario de la clínica y sus cierres (ADR-0019, decisiones 1, 4 y 7). El Administrador lo edita; los
// demás lo ven. Mientras nadie lo revise, se avisa que es el horario que el sistema puso por defecto.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, IconButton, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { deleteClosureAPI, getClinicHoursAPI, listClosuresAPI, saveClinicHoursAPI } from 'api/requests/schedulesApi';
import useConfirm from 'hooks/useConfirm';
import EmptyState from 'ui-component/display/EmptyState';
import ErrorState from 'ui-component/display/ErrorState';
import Loader from 'ui-component/extended/Loader';
import { fDateOnly } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { closureText, hoursFromWeek, weekFromHours, weekProblem } from '../schedulesTerms';
import ClosureDialog from './ClosureDialog';
import WeekHoursEditor from './WeekHoursEditor';

export default function ClinicHoursTab({ canEdit }) {
  const confirm = useConfirm();
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [week, setWeek] = useState(() => weekFromHours());
  const [reviewedAt, setReviewedAt] = useState(null);
  const [closures, setClosures] = useState([]);
  const [saving, setSaving] = useState(false);
  const closureDialog = useRef(null);

  const loadClosures = useCallback(async () => {
    const { data } = await listClosuresAPI();
    setClosures(data);
  }, []);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const [{ data }] = await Promise.all([getClinicHoursAPI(), loadClosures()]);
      setWeek(weekFromHours(data.hours));
      setReviewedAt(data.reviewedAt);
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo cargar el horario de la clínica.'));
      setStatus('error');
    }
  }, [loadClosures]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const problem = weekProblem(week, { requireOne: true });
    if (problem) {
      showError(problem);
      return;
    }
    setSaving(true);
    try {
      const { data } = await saveClinicHoursAPI(hoursFromWeek(week));
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar el horario.'));
    } finally {
      setSaving(false);
    }
  };

  const removeClosure = async (closure) => {
    const ok = await confirm({ title: `¿Quitar el cierre del ${fDateOnly(closure.date)}?`, confirmText: 'Quitar', tone: 'danger' });
    if (!ok) return;
    try {
      const { data } = await deleteClosureAPI(closure.cclId);
      showSuccess(data.message);
      await loadClosures();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo quitar el cierre.'));
    }
  };

  if (status === 'loading') return <Loader />;
  if (status === 'error') return <ErrorState message={error} onRetry={load} />;

  return (
    <Stack spacing={3}>
      {!reviewedAt && (
        <Alert severity="warning">
          {canEdit
            ? 'Este es el horario que el sistema puso por defecto (lunes a viernes de 8:00 a 18:00 y sábados de 8:00 a 12:00). Revísalo y guárdalo para que la agenda use el de tu clínica.'
            : 'El horario de la clínica todavía es el que el sistema puso por defecto. El Administrador puede ajustarlo.'}
        </Alert>
      )}
      <Stack spacing={1}>
        <Typography variant="h5">Horario semanal</Typography>
        <Typography variant="body2" color="text.secondary">
          La agenda no deja citas fuera de estos tramos. Los festivos de Colombia la clínica cierra, salvo que les pongas un tramo.
        </Typography>
      </Stack>
      <WeekHoursEditor week={week} onChange={setWeek} disabled={!canEdit} />
      {canEdit && (
        <Button variant="contained" onClick={save} disabled={saving} sx={{ alignSelf: { sm: 'flex-start' }, minHeight: 44 }}>
          Guardar horario
        </Button>
      )}
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="h5">Cierres</Typography>
        {canEdit && (
          <Button variant="outlined" onClick={() => closureDialog.current.open()}>
            Agregar cierre
          </Button>
        )}
      </Stack>
      {closures.length === 0 ? (
        <EmptyState title="No hay cierres programados" description="Un cierre bloquea la agenda un día completo o unas horas, por ejemplo una capacitación." />
      ) : (
        <List disablePadding>
          {closures.map((closure) => (
            <ListItem
              key={closure.cclId}
              divider
              secondaryAction={
                canEdit && (
                  <IconButton edge="end" aria-label={`Quitar el cierre del ${fDateOnly(closure.date)}`} onClick={() => removeClosure(closure)}>
                    <DeleteOutlineIcon />
                  </IconButton>
                )
              }
            >
              <ListItemText primary={`${fDateOnly(closure.date)} · ${closureText(closure)}`} secondary={closure.reason} />
            </ListItem>
          ))}
        </List>
      )}
      <ClosureDialog ref={closureDialog} onSaved={loadClosures} />
    </Stack>
  );
}

ClinicHoursTab.propTypes = { canEdit: PropTypes.bool.isRequired };
