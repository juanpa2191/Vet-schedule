// Detalle de una cita (ADR-0013): datos, estado, historial y las acciones que el servidor permite
// (`allowedActions`) cruzadas con los permisos (STATE_MACHINE). Atender crea en la misma operación la
// consulta (abierta, para llenarla), la vacunación o la desparasitación, y abre el registro clínico que
// resultó. Sala de espera (ADR-0022): llegó, deshacer la llegada y urgente, con el permiso de registrar
// llegadas; una cita en sala muestra la hora de llegada.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import {
  attendAppointmentAPI,
  cancelAppointmentAPI,
  checkInAppointmentAPI,
  confirmAppointmentAPI,
  getAppointmentAPI,
  markNoShowAppointmentAPI,
  setUrgentAppointmentAPI,
  undoCheckInAppointmentAPI
} from 'api/requests/appointmentsApi';
import { vaccinesApi } from 'api/requests/vaccinesApi';
import useCanDo from 'hooks/useCanDo';
import useConfirm from 'hooks/useConfirm';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import LabelValue from 'ui-component/display/LabelValue';
import SubCard from 'ui-component/cards/SubCard';
import DateField from 'ui-component/forms/DateField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { fDateTime } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ClinicalRecordDialog from 'views/clinical/clinicalRecords/components/ClinicalRecordDialog';
import VaccineLotFields from 'views/clinical/vaccinations/components/VaccineLotFields';
import { EMPTY_VACCINATION, formToVaccination } from 'views/clinical/vaccinations/vaccinationTerms';
import DewormingFields from 'views/clinical/dewormings/components/DewormingFields';
import { EMPTY_DEWORMING, formToDeworming } from 'views/clinical/dewormings/dewormingTerms';
import AppointmentDialog from './AppointmentDialog';
import ReminderStatusList from 'views/clinical/reminders/components/ReminderStatusList';
import {
  ACTION_LABELS,
  CANCEL_REASON_MAX,
  CANCEL_REASON_MIN,
  OUTSIDE_HOURS_LABEL,
  STATE_CHIP_COLORS,
  STATE_LABELS,
  TYPE_LABELS,
  URGENT_LABEL,
  WALK_IN_LABEL
} from '../appointmentTerms';

const HALF = { xs: 12, sm: 6 };
const CANCEL_FIELDS = [
  {
    name: 'reason',
    label: 'Motivo de la cancelación',
    type: 'textarea',
    rules: {
      required: 'Falta el motivo.',
      minLength: { value: CANCEL_REASON_MIN, message: `Mínimo ${CANCEL_REASON_MIN} caracteres.` },
      maxLength: { value: CANCEL_REASON_MAX, message: `Máximo ${CANCEL_REASON_MAX} caracteres.` }
    }
  }
];
const VACCINE_MODES = [
  { value: 'catalog', label: 'Del catálogo' },
  { value: 'other', label: 'Otra (escribir)' }
];
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });

// open(aptId, onChanged): `onChanged` recarga el calendario después de cada acción.
const AppointmentDetailDialog = forwardRef(function AppointmentDetailDialog(_props, ref) {
  const canDo = useCanDo();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [apt, setApt] = useState(null);
  const [panel, setPanel] = useState(null); // null | 'cancel' | 'vaccination' | 'deworming'
  const [vaccines, setVaccines] = useState([]);
  const onChanged = useRef(null);
  const key = useRef(null);
  const editDialog = useRef(null);
  const recordDialog = useRef(null);
  const cancelForm = useForm({ defaultValues: { reason: '' } });
  const vaccinationForm = useForm({ defaultValues: EMPTY_VACCINATION });
  const vaccineMode = useWatch({ control: vaccinationForm.control, name: 'vaccineMode' });
  const dewormingForm = useForm({ defaultValues: EMPTY_DEWORMING });

  const load = async (aptId) => {
    setLoading(true);
    try {
      const { data } = await getAppointmentAPI(aptId);
      setApt(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la cita.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(aptId, changed) {
      onChanged.current = changed ?? null;
      setApt(null);
      setPanel(null);
      setOpen(true);
      load(aptId);
    }
  }));

  const refresh = () => {
    load(apt.aptId);
    onChanged.current?.();
  };

  const run = async (call, fallback) => {
    try {
      const { data } = await call();
      showSuccess(data.message);
      setPanel(null);
      refresh();
      return data;
    } catch (err) {
      showError(apiErrorMessage(err, fallback));
      return null;
    }
  };

  const confirmAppointment = () => run(() => confirmAppointmentAPI(apt.aptId, newIdempotencyKey()), 'No se pudo confirmar la cita.');
  const checkIn = () => run(() => checkInAppointmentAPI(apt.aptId, newIdempotencyKey()), 'No se pudo registrar la llegada.');
  const undoCheckIn = () => run(() => undoCheckInAppointmentAPI(apt.aptId, newIdempotencyKey()), 'No se pudo deshacer la llegada.');
  const toggleUrgent = () => run(() => setUrgentAppointmentAPI(apt.aptId, !apt.urgent, newIdempotencyKey()), 'No se pudo cambiar la marca de urgente.');

  const markNoShow = async () => {
    const ok = await confirm({
      title: '¿Marcar que no asistió?',
      message: 'La cita queda cerrada como inasistencia.',
      confirmText: 'Marcar inasistencia'
    });
    if (ok) run(() => markNoShowAppointmentAPI(apt.aptId, newIdempotencyKey()), 'No se pudo registrar la inasistencia.');
  };

  const openPanel = async (name) => {
    key.current = newIdempotencyKey();
    if (name === 'cancel') cancelForm.reset({ reason: '' });
    if (name === 'deworming') dewormingForm.reset(EMPTY_DEWORMING);
    if (name === 'vaccination') {
      vaccinationForm.reset(EMPTY_VACCINATION);
      try {
        const { data } = await vaccinesApi.select();
        setVaccines(data);
      } catch {
        setVaccines([]);
      }
    }
    setPanel(name);
  };

  const submitCancel = cancelForm.handleSubmit(({ reason }) =>
    run(() => cancelAppointmentAPI(apt.aptId, reason.trim(), key.current), 'No se pudo cancelar la cita.')
  );

  // Atender: el registro que resultó se abre para seguir con él (llenar y cerrar la consulta).
  const attend = async (vaccination, deworming = null) => {
    const call = deworming ? () => attendAppointmentAPI(apt.aptId, null, key.current, deworming) : () => attendAppointmentAPI(apt.aptId, vaccination, key.current);
    const data = await run(call, 'No se pudo atender la cita.');
    if (data?.clrId) recordDialog.current.open({ clrId: data.clrId, type: data.recordType });
  };

  const attendConsultation = async () => {
    const ok = await confirm({
      title: '¿Atender la cita?',
      message: 'Se abre una consulta nueva para esta mascota, ligada a la cita.',
      confirmText: 'Atender',
      tone: 'primary'
    });
    if (!ok) return;
    key.current = newIdempotencyKey();
    attend(null);
  };

  const submitVaccination = vaccinationForm.handleSubmit((values) => attend(formToVaccination(values)));
  const submitDeworming = dewormingForm.handleSubmit((values) => attend(null, formToDeworming(values)));

  const allows = (action) => Boolean(apt?.allowedActions?.includes(action));
  const can = (permission) => canDo(`clinical.appointments.${permission}`);
  const actions = apt
    ? [
        allows('edit') && can('edit') && { label: 'Editar', onClick: () => editDialog.current.open({ appointment: apt }) },
        allows('confirm') && can('confirm') && { label: 'Confirmar', onClick: confirmAppointment },
        allows('checkIn') && can('checkIn') && { label: 'Llegó', onClick: checkIn, primary: true },
        allows('undoCheckIn') && can('checkIn') && { label: 'Deshacer llegada', onClick: undoCheckIn },
        allows('urgent') && can('checkIn') && { label: apt.urgent ? 'Quitar urgente' : 'Marcar urgente', onClick: toggleUrgent },
        allows('attend') &&
          can('attend') &&
          canDo('clinical.consultations.create') && { label: 'Atender: consulta', onClick: attendConsultation, primary: true },
        allows('attend') &&
          can('attend') &&
          canDo('clinical.vaccinations.create') && { label: 'Atender: vacuna', onClick: () => openPanel('vaccination') },
        allows('attend') &&
          can('attend') &&
          canDo('clinical.dewormings.create') && { label: 'Atender: desparasitación', onClick: () => openPanel('deworming') },
        allows('noShow') && can('noShow') && { label: 'No asistió', onClick: markNoShow },
        allows('cancel') && can('cancel') && { label: 'Cancelar cita', onClick: () => openPanel('cancel'), danger: true }
      ].filter(Boolean)
    : [];

  // Los diálogos de editar y del registro van fuera de BaseDialog: mientras la cita recarga, BaseDialog
  // cambia su contenido por el indicador de carga y los desmontaría. Atender recarga la cita y en
  // seguida abre el registro creado, que así siempre está montado (lo encontró el recorrido de e2e/).
  return (
    <>
      <BaseDialog
        open={open}
        title={apt ? `${TYPE_LABELS[apt.type] ?? apt.type} · ${fDateTime(apt.start)}` : 'Cita'}
        onClose={() => setOpen(false)}
        onSubmit={(event) => event.preventDefault()}
        loading={loading}
        hideSubmit
        maxWidth="sm"
        fullScreenOnMobile
      >
        {apt && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <Chip color={STATE_CHIP_COLORS[apt.state]} label={STATE_LABELS[apt.state]} />
              {apt.outsideHours && <Chip color="warning" variant="outlined" label={OUTSIDE_HOURS_LABEL} />}
              {apt.walkIn && <Chip variant="outlined" label={WALK_IN_LABEL} />}
              {apt.state === 'ARRIVED' && apt.urgent && <Chip color="error" label={URGENT_LABEL} />}
            </Stack>
            <Grid container spacing={2}>
              <Grid size={HALF}>
                <LabelValue label="Mascota" value={`${apt.petName} · historia ${apt.petRecordNumber}`} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Propietario" value={[apt.ownerName, apt.ownerMobile].filter(Boolean).join(' · ')} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Veterinario" value={apt.vetName} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Horario" value={`${fDateTime(apt.start)} a ${fDateTime(apt.end).slice(-5)}`} />
              </Grid>
              {apt.arrivedAt && (
                <Grid size={HALF}>
                  <LabelValue label="Llegada" value={fDateTime(apt.arrivedAt)} />
                </Grid>
              )}
              <Grid size={{ xs: 12 }}>
                <LabelValue label="Motivo" value={apt.reason} />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <LabelValue label="Comentarios" value={apt.comments} sx={{ whiteSpace: 'pre-line' }} />
              </Grid>
              {apt.cancelReason && (
                <Grid size={{ xs: 12 }}>
                  <LabelValue label="Motivo de la cancelación" value={apt.cancelReason} />
                </Grid>
              )}
            </Grid>

            {canDo('clinical.reminders.view') && <ReminderStatusList aptId={apt.aptId} reloadKey={new Date(apt.updatedAt ?? 0).getTime() || 0} />}

            {apt.attentionClrId && (
              <Button
                variant="outlined"
                onClick={() => recordDialog.current.open({ clrId: apt.attentionClrId })}
                sx={{ alignSelf: 'flex-start' }}
              >
                Ver el registro de la atención
              </Button>
            )}

            {actions.length > 0 && !panel && (
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                {actions.map((action) => (
                  <Button
                    key={action.label}
                    variant={action.primary ? 'contained' : 'outlined'}
                    color={action.danger ? 'error' : 'primary'}
                    onClick={action.onClick}
                  >
                    {action.label}
                  </Button>
                ))}
              </Stack>
            )}

            {panel === 'cancel' && (
              <SubCard title="Cancelar la cita">
                <FormProvider {...cancelForm}>
                  <Stack spacing={1.5}>
                    <GenericFormSection fields={CANCEL_FIELDS} />
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                      <Button onClick={() => setPanel(null)}>Volver</Button>
                      <Button variant="contained" color="error" onClick={submitCancel} disabled={cancelForm.formState.isSubmitting}>
                        Cancelar cita
                      </Button>
                    </Stack>
                  </Stack>
                </FormProvider>
              </SubCard>
            )}

            {panel === 'vaccination' && (
              <SubCard title="Atender: registrar la vacuna">
                <FormProvider {...vaccinationForm}>
                  <Stack spacing={1.5}>
                    <RadioGroupField name="vaccineMode" label="Vacuna" options={VACCINE_MODES} />
                    {vaccineMode === 'catalog' ? (
                      <SearchSelect
                        name="vaccineId"
                        label="Vacuna del catálogo"
                        options={vaccines}
                        rules={{ required: 'Elige la vacuna.' }}
                      />
                    ) : (
                      <GenericFormSection
                        fields={[
                          {
                            name: 'vaccineOther',
                            label: 'Nombre de la vacuna',
                            rules: { required: 'Escribe el nombre de la vacuna.', ...max(80) }
                          }
                        ]}
                      />
                    )}
                    <VaccineLotFields showExpiry={false} />
                    <DateField name="nextDoseDate" label="Próxima dosis" helperText="Opcional. Se puede ajustar en la vacunación." />
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                      <Button onClick={() => setPanel(null)}>Volver</Button>
                      <Button variant="contained" onClick={submitVaccination} disabled={vaccinationForm.formState.isSubmitting}>
                        Atender y registrar
                      </Button>
                    </Stack>
                  </Stack>
                </FormProvider>
              </SubCard>
            )}

            {panel === 'deworming' && (
              <SubCard title="Atender: registrar la desparasitación">
                <FormProvider {...dewormingForm}>
                  <Stack spacing={1.5}>
                    <DewormingFields suggest showNotes={false} />
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                      <Button onClick={() => setPanel(null)}>Volver</Button>
                      <Button variant="contained" onClick={submitDeworming} disabled={dewormingForm.formState.isSubmitting}>
                        Atender y registrar
                      </Button>
                    </Stack>
                  </Stack>
                </FormProvider>
              </SubCard>
            )}

            <SubCard title="Historial">
              <List dense disablePadding>
                {apt.history.map((entry) => (
                  <ListItem key={entry.aphId} disableGutters>
                    <ListItemText
                      primary={`${ACTION_LABELS[entry.action] ?? entry.action} · ${fDateTime(entry.createdAt)} · ${entry.createdByName ?? '—'}`}
                      secondary={entry.reason ? `Motivo: ${entry.reason}` : null}
                    />
                  </ListItem>
                ))}
              </List>
              {apt.history.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                  Sin movimientos.
                </Typography>
              )}
            </SubCard>
          </Stack>
        )}
      </BaseDialog>
      <AppointmentDialog ref={editDialog} onSaved={refresh} />
      <ClinicalRecordDialog ref={recordDialog} />
    </>
  );
});

export default AppointmentDetailDialog;
