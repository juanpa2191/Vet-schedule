// Agenda (ADR-0013): calendario por mes, semana y día (en el celular, la lista del día) filtrable por
// veterinario. Un clic en un espacio libre agenda ahí; un clic en una cita abre su detalle. El color
// dice el estado (en sala; urgente resalta, ADR-0022); las canceladas se ocultan salvo que se pidan.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Button, Grid, Stack } from '@mui/material';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { getAppointmentsAPI } from 'api/requests/appointmentsApi';
import { getClinicHoursAPI } from 'api/requests/schedulesApi';
import useCanDo from 'hooks/useCanDo';
import MainCard from 'ui-component/cards/MainCard';
import EventCalendar from 'ui-component/calendar/EventCalendar';
import SearchSelect from 'ui-component/forms/SearchSelect';
import SwitchField from 'ui-component/forms/SwitchField';
import { apiErrorMessage, showError } from 'services/ToastService';
import AppointmentDialog from './components/AppointmentDialog';
import AppointmentDetailDialog from './components/AppointmentDetailDialog';
import { appointmentColor, currentWeekRange, rangeFromCalendar, STATE_LABELS, TYPE_LABELS, URGENT_LABEL, WALK_IN_LABEL } from './appointmentTerms';

const VISIBLE_STATES = 'SCHEDULED,CONFIRMED,ARRIVED,ATTENDED,NO_SHOW';

export default function AppointmentsPage() {
  const canDo = useCanDo();
  const [range, setRange] = useState(currentWeekRange);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [vets, setVets] = useState([]);
  const createDialog = useRef(null);
  const detailDialog = useRef(null);
  const filters = useForm({ defaultValues: { vetId: null, showCancelled: false } });
  const [vetId, showCancelled] = useWatch({ control: filters.control, name: ['vetId', 'showCancelled'] });

  const [hoursPending, setHoursPending] = useState(false);
  const canEditHours = canDo('clinical.schedules.editClinic');

  useEffect(() => {
    // ADR-0019, decisión 7: mientras el horario sea el que puso el sistema, se le recuerda al Administrador.
    if (!canEditHours) return;
    getClinicHoursAPI()
      .then(({ data }) => setHoursPending(!data.reviewedAt))
      .catch(() => setHoursPending(false));
  }, [canEditHours]);

  useEffect(() => {
    getVetsSelectAPI()
      .then(({ data }) => setVets(data))
      .catch(() => setVets([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getAppointmentsAPI({
        ...range,
        ...(vetId ? { vetId } : {}),
        ...(showCancelled ? {} : { states: VISIBLE_STATES })
      });
      setEvents(
        data.map((apt) => ({
          id: apt.aptId,
          title: [
            apt.petName,
            TYPE_LABELS[apt.type],
            vetId ? null : apt.vetName,
            STATE_LABELS[apt.state],
            apt.walkIn ? WALK_IN_LABEL : null,
            apt.state === 'ARRIVED' && apt.urgent ? URGENT_LABEL : null
          ]
            .filter(Boolean)
            .join(' · '),
          start: new Date(apt.start),
          end: new Date(apt.end),
          color: appointmentColor(apt)
        }))
      );
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la agenda.'));
    } finally {
      setLoading(false);
    }
  }, [range, vetId, showCancelled]);

  useEffect(() => {
    load();
  }, [load]);

  const canCreate = canDo('clinical.appointments.create');

  return (
    <MainCard
      hideTitleOnMobile
      icon={CalendarMonthIcon}
      title="Agenda"
      description="Citas por veterinario. Sin cruces: el sistema avisa si el veterinario ya tiene otra cita a esa hora."
      actions={
        canCreate ? (
          <Button variant="contained" onClick={() => createDialog.current.open({ vetId })}>
            Agendar cita
          </Button>
        ) : null
      }
    >
      <Stack spacing={2}>
        {hoursPending && (
          <Alert
            severity="warning"
            action={
              <Button component={RouterLink} to="/clinical/schedules" color="inherit" size="small">
                Revisar
              </Button>
            }
          >
            La agenda usa el horario que el sistema puso por defecto. Revisa el horario de tu clínica.
          </Alert>
        )}
        <FormProvider {...filters}>
          <Grid container spacing={2} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, sm: 6, md: 4 }}>
              <SearchSelect name="vetId" label="Veterinario" options={vets} placeholder="Todos" />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 4 }}>
              <SwitchField name="showCancelled" label="Mostrar canceladas" />
            </Grid>
          </Grid>
        </FormProvider>
        <EventCalendar
          events={events}
          loading={loading}
          onRangeChange={(next) => setRange(rangeFromCalendar(next))}
          onSelectEvent={(event) => detailDialog.current.open(event.id, load)}
          onSelectSlot={canCreate ? (slot) => createDialog.current.open({ start: slot.start.toISOString(), vetId }) : undefined}
        />
      </Stack>
      <AppointmentDialog ref={createDialog} onSaved={load} />
      <AppointmentDetailDialog ref={detailDialog} />
    </MainCard>
  );
}
