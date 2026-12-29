// Sala de espera (ADR-0022): las citas de hoy de la clínica en cuatro columnas (en el celular, cuatro
// pestañas): por llegar, en sala (con los minutos de espera; urgentes primero), en atención (la cita
// atendida con el registro abierto) y atendidos hoy (con "Cobrar" si no tienen venta). Arriba, "Llegó sin
// cita" y el filtro por veterinario. Se actualiza sola cada 30 segundos y al volver a la pestaña, sin
// tiempo real (decisión 5). Atender reutiliza el detalle de la cita, que crea el registro y lo abre.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Grid, Stack, Tab, Tabs, Typography } from '@mui/material';
import EventSeatIcon from '@mui/icons-material/EventSeat';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { checkInAppointmentAPI, listWaitingRoomAPI, setUrgentAppointmentAPI, undoCheckInAppointmentAPI } from 'api/requests/appointmentsApi';
import useAuth from 'hooks/useAuth';
import useCanDo from 'hooks/useCanDo';
import useConfirm from 'hooks/useConfirm';
import MainCard from 'ui-component/cards/MainCard';
import ErrorState from 'ui-component/display/ErrorState';
import Spinner from 'ui-component/display/Spinner';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ClinicalRecordDialog from 'views/clinical/clinicalRecords/components/ClinicalRecordDialog';
import AppointmentDetailDialog from './components/AppointmentDetailDialog';
import LeftDialog from './components/LeftDialog';
import WaitingRoomCard from './components/WaitingRoomCard';
import WalkInDialog from './components/WalkInDialog';
import { ownFirst, ROOM_REFRESH_MS, WAITING_ROOM_COLUMNS } from './appointmentTerms';

export default function WaitingRoomPage() {
  const canDo = useCanDo();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [vets, setVets] = useState([]);
  const [tab, setTab] = useState('waiting');
  const filters = useForm({ defaultValues: { vetId: null } });
  const vetId = useWatch({ control: filters.control, name: 'vetId' });
  const loaded = useRef(false);
  const walkInDialog = useRef(null);
  const detailDialog = useRef(null);
  const recordDialog = useRef(null);
  const leftDialog = useRef(null);

  useEffect(() => {
    getVetsSelectAPI()
      .then(({ data }) => setVets(data))
      .catch(() => setVets([]));
  }, []);

  const load = useCallback(async () => {
    try {
      const { data } = await listWaitingRoomAPI(vetId ? { vetId } : {});
      loaded.current = true;
      setRoom(data);
      setError(null);
      setStale(false);
    } catch (err) {
      // Con datos en pantalla se conservan y se avisa; sin datos, el estado de error con "Reintentar".
      if (loaded.current) setStale(true);
      else setError(apiErrorMessage(err, 'No se pudo cargar la sala de espera.'));
    }
  }, [vetId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, ROOM_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const run = async (call, fallback) => {
    try {
      const { data } = await call();
      showSuccess(data.message);
    } catch (err) {
      showError(apiErrorMessage(err, fallback));
    }
    load();
  };

  const checkIn = (apt) => run(() => checkInAppointmentAPI(apt.aptId, newIdempotencyKey()), 'No se pudo registrar la llegada.');
  const toggleUrgent = (apt) =>
    run(() => setUrgentAppointmentAPI(apt.aptId, !apt.urgent, newIdempotencyKey()), 'No se pudo cambiar la marca de urgente.');
  const undoCheckIn = async (apt) => {
    const ok = await confirm({
      title: '¿Deshacer la llegada?',
      message: `${apt.petName} vuelve a "Por llegar".`,
      confirmText: 'Deshacer',
      tone: 'primary'
    });
    if (ok) run(() => undoCheckInAppointmentAPI(apt.aptId, newIdempotencyKey()), 'No se pudo deshacer la llegada.');
  };
  const openDetail = (apt) => detailDialog.current.open(apt.aptId, load);
  const openRecord = (apt) => recordDialog.current.open({ clrId: apt.attentionClrId, type: apt.recordType }, load);

  const allows = (apt, action) => Boolean(apt.allowedActions?.includes(action));
  const canCheckIn = canDo('clinical.appointments.checkIn');
  const canAttend = canDo('clinical.appointments.attend');
  const canCancel = canDo('clinical.appointments.cancel');
  const canSeeRecord = canDo('clinical.clinicalRecords.view');
  const canCharge = canDo('billing.sales.create');

  const actionsFor = (apt, column) => {
    if (column === 'upcoming') return [allows(apt, 'checkIn') && canCheckIn && { label: 'Llegó', onClick: () => checkIn(apt), primary: true }].filter(Boolean);
    if (column === 'waiting') {
      return [
        allows(apt, 'attend') && canAttend && { label: 'Atender', onClick: () => openDetail(apt), primary: true },
        allows(apt, 'urgent') && canCheckIn && { label: apt.urgent ? 'Quitar urgente' : 'Urgente', onClick: () => toggleUrgent(apt) },
        allows(apt, 'undoCheckIn') && canCheckIn && { label: 'Deshacer', onClick: () => undoCheckIn(apt) },
        allows(apt, 'cancel') && canCancel && { label: 'Se fue', onClick: () => leftDialog.current.open(apt), danger: true }
      ].filter(Boolean);
    }
    const record = apt.attentionClrId && canSeeRecord ? [{ label: 'Ver registro', onClick: () => openRecord(apt), primary: column === 'inAttention' }] : [];
    if (column === 'inAttention') return record;
    const charge =
      !apt.hasSale && canCharge && apt.ownId
        ? [{ label: 'Cobrar', onClick: () => navigate(`/billing/sales?ownId=${apt.ownId}&petId=${apt.petId}`), primary: true }]
        : [];
    return [...charge, ...record];
  };

  // Cada veterinario ve primero los suyos; en la sala manda la urgencia y la llegada (decisión 4).
  const itemsOf = (column) => {
    const items = room?.[column] ?? [];
    return column === 'waiting' ? items : ownFirst(items, user?.useId);
  };

  let content;
  if (error) content = <ErrorState message={error} onRetry={load} />;
  else if (!room) content = <Spinner center />;
  else {
    content = (
      <>
        <Tabs
          value={tab}
          onChange={(_event, value) => setTab(value)}
          variant="scrollable"
          allowScrollButtonsMobile
          aria-label="Columnas de la sala de espera"
          sx={{ display: { xs: 'flex', md: 'none' }, mb: 2 }}
        >
          {WAITING_ROOM_COLUMNS.map((column) => (
            <Tab key={column.key} value={column.key} label={`${column.label} (${room[column.key].length})`} sx={{ minHeight: 44 }} />
          ))}
        </Tabs>
        <Grid container spacing={2}>
          {WAITING_ROOM_COLUMNS.map((column) => {
            const items = itemsOf(column.key);
            return (
              <Grid
                key={column.key}
                size={{ xs: 12, md: 6, lg: 3 }}
                sx={{ display: { xs: tab === column.key ? 'block' : 'none', md: 'block' } }}
              >
                <Box component="section" aria-label={column.label}>
                  <Typography variant="h5" component="h2" sx={{ display: { xs: 'none', md: 'block' }, mb: 1.5 }}>
                    {`${column.label} (${items.length})`}
                  </Typography>
                  <Stack spacing={1.5}>
                    {items.map((apt) => (
                      <WaitingRoomCard key={apt.aptId} apt={apt} column={column.key} actions={actionsFor(apt, column.key)} onOpen={() => openDetail(apt)} />
                    ))}
                    {items.length === 0 && (
                      <Typography variant="body2" color="text.secondary">
                        {column.empty}
                      </Typography>
                    )}
                  </Stack>
                </Box>
              </Grid>
            );
          })}
        </Grid>
      </>
    );
  }

  return (
    <MainCard
      hideTitleOnMobile
      icon={EventSeatIcon}
      title="Sala de espera"
      description="Las citas de hoy: quién llegó, cuánto lleva esperando y quién está en atención. Se actualiza cada 30 segundos."
      actions={
        canCheckIn ? (
          <Button variant="contained" onClick={() => walkInDialog.current.open()}>
            Llegó sin cita
          </Button>
        ) : null
      }
    >
      <Stack spacing={2}>
        <FormProvider {...filters}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, md: 4 }}>
              <SearchSelect name="vetId" label="Veterinario" options={vets} placeholder="Todos" />
            </Grid>
          </Grid>
        </FormProvider>
        {stale && <Alert severity="warning">No se pudo actualizar la sala. Se vuelve a intentar en 30 segundos.</Alert>}
        <div>{content}</div>
      </Stack>
      <WalkInDialog ref={walkInDialog} onSaved={load} />
      <LeftDialog ref={leftDialog} onSaved={load} />
      <AppointmentDetailDialog ref={detailDialog} />
      <ClinicalRecordDialog ref={recordDialog} />
    </MainCard>
  );
}
