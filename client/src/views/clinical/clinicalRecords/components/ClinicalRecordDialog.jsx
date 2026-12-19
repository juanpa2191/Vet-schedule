// Detalle de un registro clínico (ADR-0009): estado, historial con quién, cuándo, por qué y qué
// cambió en cada paso, y la anulación con motivo. Las acciones salen de `allowedActions` del servidor
// cruzadas con los permisos (STATE_MACHINE). El contenido de cada tipo llega con su ADR.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { getClinicalRecordAPI, voidClinicalRecordAPI } from 'api/requests/clinicalRecordsApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import LabelValue from 'ui-component/display/LabelValue';
import SubCard from 'ui-component/cards/SubCard';
import { fDateTime } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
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
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [record, setRecord] = useState(null);
  const [voiding, setVoiding] = useState(false);
  const onChanged = useRef(null);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: { reason: '' } });

  const load = async (clrId) => {
    setLoading(true);
    try {
      const { data } = await getClinicalRecordAPI(clrId);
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
      load(row.clrId);
    }
  }));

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
      load(record.clrId);
      onChanged.current?.();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo anular el registro.'));
    }
  });

  const canVoid = record?.allowedActions?.includes('void') && canDo('clinical.clinicalRecords.void');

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
    </BaseDialog>
  );
});

export default ClinicalRecordDialog;
