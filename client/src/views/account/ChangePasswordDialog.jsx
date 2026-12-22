// Cambio de la propia contraseña, dando la actual (ADR-0001, decisión 12). Cierra las demás sesiones.
// Con `forced`, es el cambio obligatorio de la contraseña temporal (ADR-0015, decisión 4): no se puede
// cerrar, y después de cambiarla `onChanged` refresca la sesión para que la app siga.
import PropTypes from 'prop-types';
import { useEffect } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert } from '@mui/material';
import { updatePasswordAPI } from 'api/requests/authApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const PASSWORD_RULES = {
  required: 'La contraseña nueva es requerida.',
  minLength: { value: 8, message: 'Mínimo 8 caracteres.' },
  validate: (value) => (/[A-Za-z]/.test(value) && /\d/.test(value)) || 'Debe tener al menos una letra y un número.'
};

export default function ChangePasswordDialog({ open, onClose, forced = false, onChanged }) {
  const methods = useForm({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });

  useEffect(() => {
    if (open) methods.reset();
  }, [open, methods]);

  const fields = [
    {
      name: 'currentPassword',
      label: forced ? 'Contraseña temporal' : 'Contraseña actual',
      type: 'password',
      autoComplete: 'current-password',
      rules: { required: forced ? 'La contraseña temporal es requerida.' : 'La contraseña actual es requerida.' }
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
    let data;
    try {
      ({ data } = await updatePasswordAPI(currentPassword, newPassword));
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cambiar la contraseña.'));
      return;
    }
    showSuccess(data.message);
    if (onChanged) await onChanged();
    onClose();
  });

  return (
    <BaseDialog
      open={open}
      title={forced ? 'Cambia tu contraseña' : 'Cambiar contraseña'}
      onClose={onClose}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      maxWidth="xs"
      closable={!forced}
      submitText={forced ? 'Cambiar y continuar' : 'Guardar'}
    >
      {forced && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Tu contraseña es temporal. Cámbiala para continuar.
        </Alert>
      )}
      <FormProvider {...methods}>
        <GenericFormSection fields={fields} />
      </FormProvider>
    </BaseDialog>
  );
}

ChangePasswordDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  forced: PropTypes.bool,
  onChanged: PropTypes.func
};
