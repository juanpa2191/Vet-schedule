// Cierre puntual de la clínica (ADR-0019, decisión 4): un día completo (sin horas) o un tramo, con
// motivo. Desde hoy; el servidor rechaza una fecha pasada.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { createClosureAPI } from 'api/requests/schedulesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateField from 'ui-component/forms/DateField';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REASON_MAX, REASON_MIN } from '../schedulesTerms';

const EMPTY = { date: null, open: '', close: '', reason: '' };
const HALF = { xs: 6 };
const FIELDS = [
  { name: 'open', label: 'Desde', type: 'time', grid: HALF, helperText: 'Vacío: todo el día' },
  { name: 'close', label: 'Hasta', type: 'time', grid: HALF },
  {
    name: 'reason',
    label: 'Motivo',
    rules: {
      required: 'Falta el motivo.',
      validate: (value) => (value.trim().length >= REASON_MIN && value.trim().length <= REASON_MAX) || `Escribe de ${REASON_MIN} a ${REASON_MAX} caracteres.`
    }
  }
];

const ClosureDialog = forwardRef(function ClosureDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const key = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });

  useImperativeHandle(ref, () => ({
    open() {
      key.current = newIdempotencyKey();
      methods.reset(EMPTY);
      setOpen(true);
    }
  }));

  const submit = methods.handleSubmit(async ({ date, open: from, close: to, reason }) => {
    if (Boolean(from) !== Boolean(to)) {
      showError('Escribe la hora de inicio y la de fin del cierre, o ninguna para el día completo.');
      return;
    }
    try {
      const { data } = await createClosureAPI({ date, open: from || null, close: to || null, reason: reason.trim() }, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar el cierre.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Agregar cierre"
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      saving={methods.formState.isSubmitting}
      maxWidth="xs"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <Grid container>
            <Grid size={{ xs: 12 }}>
              <DateField name="date" label="Fecha" rules={{ required: 'Elige la fecha.' }} disablePast />
            </Grid>
          </Grid>
          <GenericFormSection fields={FIELDS} />
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

ClosureDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default ClosureDialog;
