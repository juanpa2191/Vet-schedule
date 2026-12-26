// "Simular mensaje del propietario" (ADR-0023, decisión 10): solo con el proveedor simulado y fuera de
// producción. Crea un mensaje entrante como si viniera del webhook; el servidor normaliza el celular.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { simulateInboundAPI } from 'api/requests/conversationsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REPLY_MAX } from '../conversationsTerms';

const EMPTY = { from: '', name: '', text: '' };
const FIELDS = [
  {
    name: 'from',
    label: 'Celular del propietario',
    grid: { xs: 12, sm: 6 },
    helperText: '10 dígitos, o con + y el indicativo del país.',
    rules: { required: 'Falta el celular.' }
  },
  {
    name: 'name',
    label: 'Nombre en WhatsApp (opcional)',
    grid: { xs: 12, sm: 6 },
    rules: { maxLength: { value: 150, message: 'Máximo 150 caracteres.' } }
  },
  {
    name: 'text',
    label: 'Mensaje',
    type: 'textarea',
    rules: {
      required: 'Escribe el mensaje.',
      validate: (value) => String(value).trim().length > 0 || 'Escribe el mensaje.',
      maxLength: { value: REPLY_MAX, message: `Máximo ${REPLY_MAX} caracteres.` }
    }
  }
];

const SimulateDialog = forwardRef(function SimulateDialog({ onSaved }, ref) {
  const methods = useForm({ defaultValues: EMPTY });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useImperativeHandle(ref, () => ({
    open(defaults = {}) {
      methods.reset({ ...EMPTY, ...defaults });
      setOpen(true);
    }
  }));

  const submit = methods.handleSubmit(async (values) => {
    setSaving(true);
    try {
      const { data } = await simulateInboundAPI({ from: values.from.trim(), name: values.name.trim() || null, text: values.text });
      showSuccess(data.message);
      setOpen(false);
      onSaved(data.cnvId);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo simular el mensaje.'));
    } finally {
      setSaving(false);
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Simular mensaje del propietario"
      onClose={() => setOpen(false)}
      onSubmit={submit}
      saving={saving}
      submitText="Simular"
      maxWidth="sm"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <GenericFormSection fields={FIELDS} />
      </FormProvider>
    </BaseDialog>
  );
});

SimulateDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default SimulateDialog;
