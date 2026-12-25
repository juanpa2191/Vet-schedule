// "Se fue" (ADR-0022, decisión 1): una cita en sala que se va sin ser atendida se cancela con su motivo,
// prellenado y editable. No es una inasistencia: la mascota sí llegó.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { cancelAppointmentAPI } from 'api/requests/appointmentsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import TextInput from 'ui-component/forms/TextInput';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, LEFT_REASON } from '../appointmentTerms';

const REASON_RULES = {
  required: 'Falta el motivo.',
  validate: (value) => String(value ?? '').trim().length >= CANCEL_REASON_MIN || `Mínimo ${CANCEL_REASON_MIN} caracteres.`
};

// open(apt): `onSaved` recarga la sala.
const LeftDialog = forwardRef(function LeftDialog({ onSaved }, ref) {
  const [apt, setApt] = useState(null);
  const key = useRef(null);
  const methods = useForm({ defaultValues: { reason: LEFT_REASON } });

  useImperativeHandle(ref, () => ({
    open(next) {
      key.current = newIdempotencyKey();
      methods.reset({ reason: LEFT_REASON });
      setApt(next);
    }
  }));

  const submit = methods.handleSubmit(async ({ reason }) => {
    try {
      const { data } = await cancelAppointmentAPI(apt.aptId, reason.trim(), key.current);
      showSuccess(data.message);
      setApt(null);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar la salida.'));
    }
  });

  return (
    <BaseDialog
      open={Boolean(apt)}
      title="Se fue sin ser atendido"
      onClose={() => setApt(null)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      saving={methods.formState.isSubmitting}
      submitText="Registrar salida"
      maxWidth="xs"
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <Typography>{apt ? `La cita de ${apt.petName} queda cancelada con este motivo.` : ''}</Typography>
          <TextInput name="reason" label="Motivo" type="textarea" maxLength={CANCEL_REASON_MAX} rules={REASON_RULES} />
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

LeftDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default LeftDialog;
