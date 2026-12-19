// Detalle de un registro clínico (ADR-0009): estado, contenido del tipo, historial con quién, cuándo,
// por qué y qué cambió en cada paso, y la anulación con motivo. Las acciones salen de `allowedActions`
// del servidor cruzadas con los permisos (STATE_MACHINE). Consulta: editar, cerrar y corregir (ADR-0010).
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { getClinicalRecordAPI, voidClinicalRecordAPI } from 'api/requests/clinicalRecordsApi';
import { closeConsultationAPI, getConsultationAPI } from 'api/requests/consultationsApi';
import useConfirm from 'hooks/useConfirm';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import LabelValue from 'ui-component/display/LabelValue';
import SubCard from 'ui-component/cards/SubCard';
import { fDateTime } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ConsultationDialog from 'views/clinical/consultations/components/ConsultationDialog';
import ConsultationSummary from 'views/clinical/consultations/components/ConsultationSummary';
import {
  ACTION_LABELS,
  changeValue,
  fieldLabel,
  REASON_MAX,
  REASON_MIN,
  STATE_COLORS,
  STATE_LABELS,
  TYPE_LABELS
} from '../clinicalRecordTerms';

const HALF = { xs: 12, sm: 6 };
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
  const consultationDialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [record, setRecord] = useState(null);
  const [voiding, setVoiding] = useState(false);
  const onChanged = useRef(null);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: { reason: '' } });

  // Una consulta trae la base y su contenido en una sola llamada; los demás tipos, la base.
  const load = async (clrId, type) => {
    setLoading(true);
    try {
      const { data } = type === 'CONSULTATION' ? await getConsultationAPI(clrId) : await getClinicalRecordAPI(clrId);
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
      setOpen(true);
      load(row.clrId, row.type);
    }
  }));

  const refresh = () => {
    load(record.clrId, record.type);
    onChanged.current?.();
  };

  const closeRecord = async () => {
    const ok = await confirm({
      title: '¿Cerrar y firmar la consulta?',
      message: 'Después de cerrarla solo se puede corregir con un motivo.',
      confirmText: 'Cerrar y firmar',
      tone: 'primary'
    });
    if (!ok) return;
    try {
      const { data } = await closeConsultationAPI(record.clrId, newIdempotencyKey());
      showSuccess(data.message);
      refresh();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cerrar la consulta.'));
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
  const isConsultation = record?.type === 'CONSULTATION' && record.consultation;
  const consultationActions =
    isConsultation &&
    [
      allows('edit') &&
        canDo('clinical.consultations.edit') && {
          label: 'Editar',
          onClick: () => consultationDialog.current.open({ mode: 'edit', clrId: record.clrId, consultation: record.consultation })
        },
      allows('close') && canDo('clinical.consultations.close') && { label: 'Cerrar y firmar', onClick: closeRecord, primary: true },
      allows('correct') &&
        canDo('clinical.consultations.correct') && {
          label: 'Corregir',
          onClick: () => consultationDialog.current.open({ mode: 'correct', clrId: record.clrId, consultation: record.consultation })
        }
    ].filter(Boolean);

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

          {isConsultation && (
            <SubCard title="Consulta">
              <ConsultationSummary consultation={record.consultation} />
              {consultationActions.length > 0 && (
                <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap' }} useFlexGap>
                  {consultationActions.map((action) => (
                    <Button key={action.label} variant={action.primary ? 'contained' : 'outlined'} onClick={action.onClick}>
                      {action.label}
                    </Button>
                  ))}
                </Stack>
              )}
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
                        {fieldLabel(change.field)}: {changeValue(change.field, change.oldValue)} →{' '}
                        {changeValue(change.field, change.newValue)}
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
      <ConsultationDialog ref={consultationDialog} onSaved={refresh} />
    </BaseDialog>
  );
});

export default ClinicalRecordDialog;
