// Horario y ausencias de cada veterinario (ADR-0019, decisiones 2 y 5). Sin horario propio atiende en el
// de la clínica; con horario propio, solo dentro de los dos. El Administrador edita a cualquiera; el
// veterinario, solo el suyo.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Autocomplete, Button, FormControlLabel, IconButton, List, ListItem, ListItemText, Stack, Switch, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { deleteAbsenceAPI, getVetScheduleAPI, saveVetHoursAPI } from 'api/requests/schedulesApi';
import useAuth from 'hooks/useAuth';
import useConfirm from 'hooks/useConfirm';
import EmptyState from 'ui-component/display/EmptyState';
import ErrorState from 'ui-component/display/ErrorState';
import Loader from 'ui-component/extended/Loader';
import { fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { hoursFromWeek, weekFromHours, weekProblem } from '../schedulesTerms';
import AbsenceDialog from './AbsenceDialog';
import WeekHoursEditor from './WeekHoursEditor';

export default function VetScheduleTab({ canEditAny, canEditOwn }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [vets, setVets] = useState([]);
  const [vet, setVet] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [ownHours, setOwnHours] = useState(false);
  const [week, setWeek] = useState(() => weekFromHours());
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const absenceDialog = useRef(null);

  useEffect(() => {
    getVetsSelectAPI()
      .then(({ data }) => {
        setVets(data);
        setVet(data.find((item) => item.value === user?.useId) ?? data[0] ?? null);
      })
      .catch((err) => showError(apiErrorMessage(err, 'No se pudo cargar la lista de veterinarios.')));
  }, [user?.useId]);

  const load = useCallback(async () => {
    if (!vet) return;
    setStatus('loading');
    try {
      const { data } = await getVetScheduleAPI(vet.value);
      setSchedule(data);
      setOwnHours(!data.usesClinicHours);
      setWeek(weekFromHours(data.hours));
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo cargar el horario del veterinario.'));
      setStatus('error');
    }
  }, [vet]);

  useEffect(() => {
    load();
  }, [load]);

  const canEdit = canEditAny || (canEditOwn && vet?.value === user?.useId);

  const save = async () => {
    const hours = ownHours ? hoursFromWeek(week) : [];
    const problem = ownHours ? weekProblem(week, { requireOne: true }) : null;
    if (problem) {
      showError(problem);
      return;
    }
    setSaving(true);
    try {
      const { data } = await saveVetHoursAPI(vet.value, hours);
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar el horario del veterinario.'));
    } finally {
      setSaving(false);
    }
  };

  const removeAbsence = async (absence) => {
    const ok = await confirm({ title: '¿Quitar esta ausencia?', message: absence.reason, confirmText: 'Quitar', tone: 'danger' });
    if (!ok) return;
    try {
      const { data } = await deleteAbsenceAPI(absence.vabId);
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo quitar la ausencia.'));
    }
  };

  return (
    <Stack spacing={3}>
      <Autocomplete
        options={vets}
        value={vet}
        onChange={(_event, next) => setVet(next)}
        isOptionEqualToValue={(option, value) => option.value === value.value}
        getOptionLabel={(option) => option.label ?? ''}
        renderInput={(params) => <TextField {...params} label="Veterinario" />}
        disableClearable={Boolean(vet)}
      />
      {!vet && <EmptyState title="No hay veterinarios activos" description="Un veterinario aparece aquí cuando tiene tarjeta profesional." />}
      {status === 'loading' && <Loader />}
      {status === 'error' && <ErrorState message={error} onRetry={load} />}
      {status === 'ready' && schedule && (
        <>
          <Stack spacing={1}>
            <Typography variant="h5">Horario</Typography>
            <FormControlLabel
              control={<Switch checked={!ownHours} onChange={(event) => setOwnHours(!event.target.checked)} disabled={!canEdit} />}
              label="Atiende en el horario de la clínica"
            />
            {ownHours && (
              <Typography variant="body2" color="text.secondary">
                Solo se le agenda cuando la clínica y este horario coinciden.
              </Typography>
            )}
          </Stack>
          {ownHours && <WeekHoursEditor week={week} onChange={setWeek} disabled={!canEdit} />}
          {canEdit && (
            <Button variant="contained" onClick={save} disabled={saving} sx={{ alignSelf: { sm: 'flex-start' }, minHeight: 44 }}>
              Guardar horario del veterinario
            </Button>
          )}
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="h5">Ausencias</Typography>
            {canEdit && (
              <Button variant="outlined" onClick={() => absenceDialog.current.open({ vetId: schedule.vetId, vetName: schedule.vetName })}>
                Agregar ausencia
              </Button>
            )}
          </Stack>
          {schedule.absences.length === 0 ? (
            <EmptyState title="Sin ausencias próximas" description="Vacaciones, incapacidades o permisos: mientras duren no se le agenda." />
          ) : (
            <List disablePadding>
              {schedule.absences.map((absence) => (
                <ListItem
                  key={absence.vabId}
                  divider
                  secondaryAction={
                    canEdit && (
                      <IconButton edge="end" aria-label="Quitar la ausencia" onClick={() => removeAbsence(absence)}>
                        <DeleteOutlineIcon />
                      </IconButton>
                    )
                  }
                >
                  <ListItemText primary={`${fDateTime(absence.start)} a ${fDateTime(absence.end)}`} secondary={absence.reason} />
                </ListItem>
              ))}
            </List>
          )}
          <AbsenceDialog ref={absenceDialog} onSaved={load} />
        </>
      )}
    </Stack>
  );
}

VetScheduleTab.propTypes = { canEditAny: PropTypes.bool.isRequired, canEditOwn: PropTypes.bool.isRequired };
