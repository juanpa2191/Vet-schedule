// Cambio de la propia contraseña, dando la actual (ADR-0001, decisión 12). Cierra las demás sesiones.
import PropTypes from 'prop-types';
import { useEffect } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { updatePasswordAPI } from 'api/requests/authApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const PASSWORD_RULES = {
  required: 'La contraseña nueva es requerida.',
  minLength: { value: 8, message: 'Mínimo 8 caracteres.' },
  validate: (value) => (/[A-Za-z]/.test(value) && /\d/.test(value)) || 'Debe tener al menos una letra y un número.'
};

export default function ChangePasswordDialog({ open, onClose }) {
  const methods = useForm({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });

  useEffect(() => {
    if (open) methods.reset();
  }, [open, methods]);

  const fields = [
    {
      name: 'currentPassword',
      label: 'Contraseña actual',
      type: 'password',
      autoComplete: 'current-password',
      rules: { required: 'La contraseña actual es requerida.' }
    },
    {
      name: 'newPassword',
      label: 'Contraseña nueva',
      type: 'password',
      autoComplete: 'new-password',
      rules: PASSWORD_RULES,
      helperText: 'Mínimo 8 caracteres, con letras y números.'
    },
    {
      name: 'confirmPassword',
      label: 'Repite la contraseña nueva',
      type: 'password',
      autoComplete: 'new-password',
      rules: { validate: (value) => value === methods.getValues('newPassword') || 'Las contraseñas no coinciden.' }
    }
  ];

  const onSubmit = methods.handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      const { data } = await updatePasswordAPI(currentPassword, newPassword);
      showSuccess(data.message);
      onClose();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cambiar la contraseña.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Cambiar contraseña"
      onClose={onClose}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      maxWidth="xs"
    >
      <FormProvider {...methods}>
        <GenericFormSection fields={fields} />
      </FormProvider>
    </BaseDialog>
  );
}

ChangePasswordDialog.propTypes = { open: PropTypes.bool.isRequired, onClose: PropTypes.func.isRequired };
