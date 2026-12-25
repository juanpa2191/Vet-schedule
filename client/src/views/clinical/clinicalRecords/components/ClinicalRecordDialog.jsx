// Detalle de un registro clínico (ADR-0009): estado, contenido del tipo, historial con quién, cuándo,
// por qué y qué cambió en cada paso, y la anulación con motivo. Las acciones salen de `allowedActions`
// del servidor cruzadas con los permisos (STATE_MACHINE). Cada tipo (consulta ADR-0010, vacunación
// ADR-0011, desparasitación ADR-0021, fórmula ADR-0012) trae su contenido, su diálogo para editar y corregir, y su cierre; la
// fórmula cerrada además se imprime en PDF. Consulta, vacunación y desparasitación reciben adjuntos
// (ADR-0020), también cerradas; un registro anulado no.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Alert, Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { getClinicalRecordAPI, getVetsSelectAPI, voidClinicalRecordAPI } from 'api/requests/clinicalRecordsApi';
import { closeConsultationAPI, getConsultationAPI } from 'api/requests/consultationsApi';
import { closeVaccinationAPI, getVaccinationAPI } from 'api/requests/vaccinationsApi';
import { closeDewormingAPI, getDewormingAPI } from 'api/requests/dewormingsApi';
import { closePrescriptionAPI, getPrescriptionAPI, getPrescriptionPdfAPI } from 'api/requests/prescriptionsApi';
import useConfirm from 'hooks/useConfirm';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import CheckboxField from 'ui-component/forms/CheckboxField';
import DateTimeField from 'ui-component/forms/DateTimeField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import LabelValue from 'ui-component/display/LabelValue';
import SubCard from 'ui-component/cards/SubCard';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { downloadBlob } from 'utils/download';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import FreeSlots from 'views/clinical/appointments/components/FreeSlots';
import { DEFAULT_MINUTES, OUTSIDE_HOURS_LABEL } from 'views/clinical/appointments/appointmentTerms';
import ConsultationDialog from 'views/clinical/consultations/components/ConsultationDialog';
import ConsultationSummary from 'views/clinical/consultations/components/ConsultationSummary';
import VaccinationDialog from 'views/clinical/vaccinations/components/VaccinationDialog';
import VaccinationSummary from 'views/clinical/vaccinations/components/VaccinationSummary';
import DewormingDialog from 'views/clinical/dewormings/components/DewormingDialog';
import DewormingSummary from 'views/clinical/dewormings/components/DewormingSummary';
import PrescriptionDialog from 'views/clinical/prescriptions/components/PrescriptionDialog';
import PrescriptionSummary from 'views/clinical/prescriptions/components/PrescriptionSummary';
import { blobErrorMessage } from 'views/clinical/prescriptions/prescriptionTerms';
import AttachmentsSection from 'views/clinical/attachments/components/AttachmentsSection';
import { ATTACHABLE_RECORD_TYPES } from 'views/clinical/attachments/attachmentsTerms';
import {
  ACTION_LABELS,
  changeSide,
  fieldLabel,
  REASON_MAX,
  REASON_MIN,
  STATE_COLORS,
  STATE_LABELS,
  TYPE_LABELS
} from '../clinicalRecordTerms';

const HALF = { xs: 12, sm: 6 };

// Lo propio de cada tipo: dónde está su contenido, cómo se carga y cierra, y con qué se lee.
const SUBTYPES = {
  CONSULTATION: {
    content: 'consultation',
    permission: 'clinical.consultations',
    title: 'Consulta',
    noun: 'la consulta',
    load: getConsultationAPI,
    close: closeConsultationAPI,
    Summary: ConsultationSummary
  },
  VACCINATION: {
    content: 'vaccination',
    permission: 'clinical.vaccinations',
    title: 'Vacunación',
    noun: 'la vacunación',
    load: getVaccinationAPI,
    close: closeVaccinationAPI,
    Summary: VaccinationSummary
  },
  DEWORMING: {
    content: 'deworming',
    permission: 'clinical.dewormings',
    title: 'Desparasitación',
    noun: 'la desparasitación',
    load: getDewormingAPI,
    close: closeDewormingAPI,
    Summary: DewormingSummary
  },
  PRESCRIPTION: {
    content: 'prescription',
    permission: 'clinical.prescriptions',
    title: 'Fórmula médica',
    noun: 'la fórmula',
    load: getPrescriptionAPI,
    close: closePrescriptionAPI,
    Summary: PrescriptionSummary
  }
};


const REASON_FIELDS = [
  {
    name: 'reason',
    label: 'Motivo de la anulación',
    type: 'textarea',
    rules: {
      required: 'Falta el motivo.',
      minLength: { value: REASON_MIN, message: `Mínimo ${REASON_MIN} caracteres.` },
      maxLength: { value: REASON_MAX, message: `Máximo ${REASON_MAX} caracteres.` }
    }
  }
];

// open(row, onChanged): `onChanged` recarga la historia después de anular.
const ClinicalRecordDialog = forwardRef(function ClinicalRecordDialog(_props, ref) {
  const canDo = useCanDo();
  const confirm = useConfirm();
  const dialogs = { CONSULTATION: useRef(null), VACCINATION: useRef(null), PRESCRIPTION: useRef(null), DEWORMING: useRef(null) };
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [record, setRecord] = useState(null);
  const [voiding, setVoiding] = useState(false);
  const onChanged = useRef(null);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: { reason: '' } });
  // Cerrar una consulta con próximo control ofrece agendar la cita en la misma operación (ADR-0010, decisión 5).
  const [scheduling, setScheduling] = useState(false);
  const [vets, setVets] = useState([]);
  const controlForm = useForm({ defaultValues: { start: null, vetId: null, outsideHours: false } });
  const [controlVetId, controlStart] = useWatch({ control: controlForm.control, name: ['vetId', 'start'] });

  // Cada tipo trae la base y su contenido en una sola llamada.
  // `quiet`: recarga sin el indicador de carga (después de un adjunto, solo cambia el historial).
  const load = async (clrId, type, { quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      // Sin el tipo (por ejemplo, desde la agenda), la base dice cuál es y se pide su contenido.
      let { data } = SUBTYPES[type] ? await SUBTYPES[type].load(clrId) : await getClinicalRecordAPI(clrId);
      if (!type && SUBTYPES[data.type]) ({ data } = await SUBTYPES[data.type].load(clrId));
      setRecord(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar el registro.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(row, changed) {
      onChanged.current = changed ?? null;
      setRecord(null);
      setVoiding(false);
      setScheduling(false);
      setOpen(true);
      load(row.clrId, row.type);
    }
  }));

  const refresh = () => {
    load(record.clrId, record.type);
    onChanged.current?.();
  };

  const closeRecord = async () => {
    const subtype = SUBTYPES[record.type];
    const nextControl = record.type === 'CONSULTATION' ? record.consultation?.nextControlDate : null;
    if (nextControl && canDo('clinical.appointments.create')) {
      // Propone el día del control a las 9:00 (hora del navegador) con el veterinario responsable.
      const [year, month, day] = nextControl.split('-').map(Number);
      controlForm.reset({ start: new Date(year, month - 1, day, 9, 0).toISOString(), vetId: record.vetId, outsideHours: false });
      setScheduling(true);
      getVetsSelectAPI()
        .then(({ data }) => setVets(data))
        .catch(() => setVets([]));
      return;
    }
    const ok = await confirm({
      title: `¿Cerrar y firmar ${subtype.noun}?`,
      message: 'Después de cerrarla solo se puede corregir con un motivo.',
      confirmText: 'Cerrar y firmar',
      tone: 'primary'
    });
    if (!ok) return;
    try {
      const { data } = await subtype.close(record.clrId, newIdempotencyKey());
      showSuccess(data.message);
      refresh();
    } catch (err) {
      showError(apiErrorMessage(err, `No se pudo cerrar ${subtype.noun}.`));
    }
  };

  const closeConsultation = async (control) => {
    try {
      const { data } = await closeConsultationAPI(record.clrId, newIdempotencyKey(), control);
      showSuccess(data.message);
      setScheduling(false);
      refresh();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cerrar la consulta.'));
    }
  };

  const submitControl = controlForm.handleSubmit(({ start, vetId, outsideHours }) =>
    closeConsultation({ start, vetId, ...(outsideHours && canDo('clinical.appointments.outsideHours') ? { outsideHours: true } : {}) })
  );

  const printPrescription = async () => {
    try {
      const { data } = await getPrescriptionPdfAPI(record.clrId);
      downloadBlob(data, `formula-${record.prescription.number}.pdf`);
    } catch (err) {
      showError(await blobErrorMessage(err, 'No se pudo generar el PDF de la fórmula.'));
    }
  };

  const startVoid = () => {
    idempotencyKey.current = newIdempotencyKey();
    methods.reset({ reason: '' });
    setVoiding(true);
  };

  const submitVoid = methods.handleSubmit(async ({ reason }) => {
    try {
      const { data } = await voidClinicalRecordAPI(record.clrId, reason.trim(), idempotencyKey.current);
      showSuccess(data.message);
      setVoiding(false);
      refresh();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo anular el registro.'));
    }
  });

  const allows = (action) => Boolean(record?.allowedActions?.includes(action));
  const canVoid = allows('void') && canDo('clinical.clinicalRecords.void');
  const subtype = record ? SUBTYPES[record.type] : null;
  const content = subtype ? record[subtype.content] : null;
  const openSubtype = (mode) =>
    dialogs[record.type].current.open({
      mode,
      clrId: record.clrId,
      petId: record.petId,
      attendedAt: record.attendedAt,
      [subtype.content]: content
    });
  const subtypeActions = content
    ? [
        allows('edit') && canDo(`${subtype.permission}.edit`) && { label: 'Editar', onClick: () => openSubtype('edit') },
        allows('close') && canDo(`${subtype.permission}.close`) && { label: 'Cerrar y firmar', onClick: closeRecord, primary: true },
        allows('correct') && canDo(`${subtype.permission}.correct`) && { label: 'Corregir', onClick: () => openSubtype('correct') },
        record.type === 'PRESCRIPTION' &&
          record.state === 'CLOSED' &&
          canDo('clinical.prescriptions.print') && { label: 'Imprimir PDF', onClick: printPrescription, primary: !allows('close') }
      ].filter(Boolean)
    : [];

  return (
    <BaseDialog
      open={open}
      title={record ? `${TYPE_LABELS[record.type] ?? record.type} · ${fDateTime(record.attendedAt)}` : 'Registro clínico'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => event.preventDefault()}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {record && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip color={STATE_COLORS[record.state]} label={STATE_LABELS[record.state]} />
            {record.state === 'CLOSED' && (
              <Typography variant="body2" color="text.secondary">
                Firmado por {record.closedByName} el {fDateTime(record.closedAt)}
              </Typography>
            )}
          </Stack>
          {record.state === 'VOIDED' && (
            <Alert severity="info">
              Anulado por {record.voidedByName} el {fDateTime(record.voidedAt)}: {record.voidReason}
            </Alert>
          )}
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <LabelValue label="Mascota" value={record.petName ? `${record.petName} · historia ${record.petRecordNumber}` : null} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Veterinario responsable" value={record.vetName} />
            </Grid>
          </Grid>

          {content && (
            <SubCard title={subtype.title}>
              <subtype.Summary {...{ [subtype.content]: content }} />
              {subtypeActions.length > 0 && (
                <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap' }} useFlexGap>
                  {subtypeActions.map((action) => (
                    <Button key={action.label} variant={action.primary ? 'contained' : 'outlined'} onClick={action.onClick}>
                      {action.label}
                    </Button>
                  ))}
                </Stack>
              )}
            </SubCard>
          )}

          {record.state !== 'VOIDED' && ATTACHABLE_RECORD_TYPES.includes(record.type) && (
            <AttachmentsSection
              petId={record.petId}
              clrId={record.clrId}
              onChanged={() => {
                load(record.clrId, record.type, { quiet: true });
                onChanged.current?.();
              }}
            />
          )}

          {scheduling && (
            <SubCard title="Cerrar y agendar el control">
              <FormProvider {...controlForm}>
                <Stack spacing={1.5}>
                  <Typography variant="body2" color="text.secondary">
                    La consulta tiene próximo control el {fDateOnly(record.consultation.nextControlDate)}. Elige la hora y el veterinario:
                    la consulta se cierra y la cita queda agendada en un solo paso.
                  </Typography>
                  <DateTimeField name="start" label="Hora del control" rules={{ required: 'Elige la hora.' }} />
                  <SearchSelect name="vetId" label="Veterinario" options={vets} rules={{ required: 'Elige el veterinario.' }} />
                  <FreeSlots
                    vetId={controlVetId}
                    date={record.consultation.nextControlDate}
                    minutes={DEFAULT_MINUTES}
                    selected={controlStart}
                    onPick={(value) => controlForm.setValue('start', value, { shouldValidate: true })}
                  />
                  {canDo('clinical.appointments.outsideHours') && <CheckboxField name="outsideHours" label={OUTSIDE_HOURS_LABEL} />}
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }} useFlexGap>
                    <Button onClick={() => setScheduling(false)}>Volver</Button>
                    <Button onClick={() => closeConsultation(null)}>Cerrar sin agendar</Button>
                    <Button variant="contained" onClick={submitControl} disabled={controlForm.formState.isSubmitting}>
                      Cerrar y agendar
                    </Button>
                  </Stack>
                </Stack>
              </FormProvider>
            </SubCard>
          )}

          <SubCard title="Historial">
            <List dense disablePadding>
              {record.history.map((entry) => (
                <ListItem key={entry.crhId} disableGutters sx={{ display: 'block' }}>
                  <ListItemText
                    primary={`${ACTION_LABELS[entry.action] ?? entry.action} · ${fDateTime(entry.createdAt)} · ${entry.createdByName ?? '—'}`}
                    secondary={entry.reason ? `Motivo: ${entry.reason}` : null}
                  />
                  {entry.changes
                    .filter((change) => change.field !== 'motivo')
                    .map((change) => (
                      <Typography
                        key={`${entry.crhId}-${change.field}`}
                        variant="caption"
                        component="div"
                        color="text.secondary"
                        sx={{ pl: 2 }}
                      >
                        {fieldLabel(change.field)}: {changeSide(change, 'old')} →{' '}
                        {changeSide(change, 'new')}
                      </Typography>
                    ))}
                </ListItem>
              ))}
            </List>
          </SubCard>

          {canVoid &&
            (voiding ? (
              <SubCard title="Anular el registro">
                <FormProvider {...methods}>
                  <Stack spacing={1.5}>
                    <Typography variant="body2" color="text.secondary">
                      El registro no se borra: queda en la historia como anulado, con este motivo.
                    </Typography>
                    <GenericFormSection fields={REASON_FIELDS} />
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                      <Button onClick={() => setVoiding(false)}>Cancelar</Button>
                      <Button variant="contained" color="error" onClick={submitVoid} disabled={methods.formState.isSubmitting}>
                        Anular
                      </Button>
                    </Stack>
                  </Stack>
                </FormProvider>
              </SubCard>
            ) : (
              <Button color="error" onClick={startVoid} sx={{ alignSelf: 'flex-start' }}>
                Anular registro
              </Button>
            ))}
        </Stack>
      )}
      <ConsultationDialog ref={dialogs.CONSULTATION} onSaved={refresh} />
      <VaccinationDialog ref={dialogs.VACCINATION} onSaved={refresh} />
      <DewormingDialog ref={dialogs.DEWORMING} onSaved={refresh} />
      <PrescriptionDialog ref={dialogs.PRESCRIPTION} onSaved={refresh} />
    </BaseDialog>
  );
});

export default ClinicalRecordDialog;
