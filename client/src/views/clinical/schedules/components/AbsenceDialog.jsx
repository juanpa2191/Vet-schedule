// Ausencia de un veterinario (ADR-0019, decisión 5): vacaciones, incapacidad o un permiso de horas.
// Mientras dure no se le agenda. Termina en el futuro y dura como máximo 365 días.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { createAbsenceAPI } from 'api/requests/schedulesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateTimeField from 'ui-component/forms/DateTimeField';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REASON_MAX, REASON_MIN } from '../schedulesTerms';

const EMPTY = { start: null, end: null, reason: '' };
const HALF = { xs: 12, sm: 6 };
const FIELDS = [
  {
    name: 'reason',
    label: 'Motivo',
    rules: {
      required: 'Falta el motivo.',
      validate: (value) => (value.trim().length >= REASON_MIN && value.trim().length <= REASON_MAX) || `Escribe de ${REASON_MIN} a ${REASON_MAX} caracteres.`
    }
  }
];

const AbsenceDialog = forwardRef(function AbsenceDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [vet, setVet] = useState(null);
  const key = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });

  useImperativeHandle(ref, () => ({
    open(next) {
      key.current = newIdempotencyKey();
      setVet(next);
      methods.reset(EMPTY);
      setOpen(true);
    }
  }));

  const submit = methods.handleSubmit(async ({ start, end, reason }) => {
    try {
      const { data } = await createAbsenceAPI({ vetId: vet.vetId, start, end, reason: reason.trim() }, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar la ausencia.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={vet ? `Ausencia de ${vet.vetName}` : 'Ausencia'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      saving={methods.formState.isSubmitting}
      maxWidth="sm"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <DateTimeField name="start" label="Desde" rules={{ required: 'Elige el inicio.' }} />
            </Grid>
            <Grid size={HALF}>
              <DateTimeField name="end" label="Hasta" rules={{ required: 'Elige el fin.' }} disablePast />
            </Grid>
          </Grid>
          <GenericFormSection fields={FIELDS} />
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

AbsenceDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default AbsenceDialog;
