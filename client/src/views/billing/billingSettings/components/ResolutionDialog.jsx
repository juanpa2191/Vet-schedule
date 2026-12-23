// Nueva numeración autorizada por la DIAN (ADR-0017, decisión 10): reemplaza la activa del mismo tipo.
// La de facturas lleva número de resolución, vigencia y clave técnica; la de notas crédito, solo prefijo y
// rango. Clave de idempotencia nueva al abrir (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { createResolutionAPI } from 'api/requests/billingSettingsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import DateField from 'ui-component/forms/DateField';
import NumberField from 'ui-component/forms/NumberField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import TextInput from 'ui-component/forms/TextInput';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const HALF = { xs: 12, sm: 6 };
const TYPE_OPTIONS = [
  { value: 'INVOICE', label: 'Facturas electrónicas' },
  { value: 'CREDIT_NOTE', label: 'Notas crédito electrónicas' }
];
const EMPTY = { docType: 'INVOICE', resolutionNumber: '', prefix: '', from: 1, to: null, validFrom: null, validTo: null, technicalKey: '' };

function InvoiceFields() {
  const docType = useWatch({ name: 'docType' });
  if (docType !== 'INVOICE') return null;
  return (
    <>
      <Grid size={HALF}>
        <TextInput name="resolutionNumber" label="Número de resolución" maxLength={30} rules={{ required: 'Falta el número de resolución.' }} />
      </Grid>
      <Grid size={HALF}>
        <TextInput name="technicalKey" label="Clave técnica" maxLength={100} />
      </Grid>
      <Grid size={HALF}>
        <DateField name="validFrom" label="Vigente desde" rules={{ required: 'Falta la fecha.' }} />
      </Grid>
      <Grid size={HALF}>
        <DateField name="validTo" label="Vigente hasta" rules={{ required: 'Falta la fecha.' }} />
      </Grid>
    </>
  );
}

const ResolutionDialog = forwardRef(function ResolutionDialog({ onSaved }, ref) {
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

  const onSubmit = methods.handleSubmit(async (values) => {
    const invoice = values.docType === 'INVOICE';
    try {
      const { data } = await createResolutionAPI(
        {
          docType: values.docType,
          prefix: values.prefix.trim().toUpperCase(),
          from: values.from,
          to: values.to,
          ...(invoice
            ? { resolutionNumber: values.resolutionNumber.trim(), validFrom: values.validFrom, validTo: values.validTo, technicalKey: values.technicalKey.trim() || null }
            : {})
        },
        key.current
      );
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar la numeración.'));
    }
  });

  return (
    <BaseDialog open={open} title="Nueva numeración" onClose={() => setOpen(false)} onSubmit={onSubmit} saving={methods.formState.isSubmitting} submitText="Registrar" maxWidth="sm">
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <RadioGroupField name="docType" label="Para" options={TYPE_OPTIONS} />
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextInput
                name="prefix"
                label="Prefijo"
                maxLength={4}
                rules={{ required: 'Falta el prefijo.', pattern: { value: /^[A-Za-z0-9]{1,4}$/, message: 'Hasta 4 letras o números.' } }}
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <NumberField name="from" label="Desde" min={1} rules={{ required: 'Falta el número inicial.' }} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <NumberField name="to" label="Hasta" min={1} rules={{ required: 'Falta el número final.' }} />
            </Grid>
            <InvoiceFields />
          </Grid>
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

ResolutionDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default ResolutionDialog;
