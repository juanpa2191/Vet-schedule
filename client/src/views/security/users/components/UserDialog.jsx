// Diálogo de usuario. La contraseña es obligatoria al crear y opcional al editar a otro usuario.
// Campos de contraseña con autoComplete="new-password": el navegador no debe rellenar la contraseña
// de quien está conectado en el formulario de otro usuario.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Box } from '@mui/material';
import { getUserAPI, saveUserAPI } from 'api/requests/usersApi';
import { getProfilesSelectAPI } from 'api/requests/profilesApi';
import useAuth from 'hooks/useAuth';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import { newIdempotencyKey } from 'utils/idempotency';
import UserSignatureField from './UserSignatureField';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const EMPTY = { useId: null, name: '', lastname: '', email: '', proId: '', professionalCard: '', password: '' };
const PASSWORD_PATTERN = (value) =>
  !value || (value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value)) || 'Mínimo 8 caracteres, con letras y números.';

const UserDialog = forwardRef(function UserDialog({ onSaved }, ref) {
  const { user: me } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const useId = methods.watch('useId');
  const isSelf = Boolean(useId) && useId === me?.useId;

  const loadProfiles = async (includeId) => {
    const { data } = await getProfilesSelectAPI(includeId);
    setProfiles(data);
  };

  useImperativeHandle(ref, () => ({
    async newUser() {
      idempotencyKey.current = newIdempotencyKey();
      methods.reset(EMPTY);
      setOpen(true);
      setLoading(true);
      try {
        await loadProfiles();
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudieron cargar los perfiles.'));
      } finally {
        setLoading(false);
      }
    },
    async editUser(item) {
      idempotencyKey.current = null;
      methods.reset({ ...EMPTY, useId: item.useId });
      setOpen(true);
      setLoading(true);
      try {
        const [{ data }] = await Promise.all([getUserAPI(item.useId), loadProfiles(item.proId)]);
        methods.reset({
          useId: data.useId,
          name: data.name,
          lastname: data.lastname,
          email: data.email,
          proId: data.proId,
          professionalCard: data.professionalCard ?? '',
          password: ''
        });
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar el usuario.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  const fields = [
    { name: 'name', label: 'Nombre', grid: { xs: 12, sm: 6 }, rules: { required: 'El nombre es requerido.' } },
    { name: 'lastname', label: 'Apellido', grid: { xs: 12, sm: 6 }, rules: { required: 'El apellido es requerido.' } },
    {
      name: 'email',
      label: 'Correo',
      type: 'email',
      autoComplete: 'off',
      rules: { required: 'El correo es requerido.', validate: (value) => /^[^\s@]+@[^\s@]+$/.test(value) || 'Correo inválido.' }
    },
    {
      name: 'proId',
      label: 'Perfil',
      type: 'select',
      options: profiles.map((p) => ({ value: p.value, label: p.label })),
      rules: { required: 'El perfil es requerido.' }
    },
    {
      name: 'professionalCard',
      label: 'Tarjeta profesional (opcional)',
      helperText: 'Obligatoria para quien firma registros clínicos y fórmulas.',
      rules: { maxLength: { value: 30, message: 'Máximo 30 caracteres.' } }
    },
    ...(isSelf
      ? []
      : [
          {
            name: 'password',
            label: useId ? 'Contraseña nueva (opcional)' : 'Contraseña',
            type: 'password',
            autoComplete: 'new-password',
            helperText: useId
              ? 'Si la cambias, se cierran las sesiones abiertas del usuario.'
              : 'Mínimo 8 caracteres, con letras y números.',
            rules: { required: useId ? false : 'La contraseña es requerida.', validate: PASSWORD_PATTERN }
          }
        ])
  ];

  const onSubmit = methods.handleSubmit(async ({ password, ...values }) => {
    try {
      const { data } = await saveUserAPI({ ...values, ...(password ? { password } : {}) }, idempotencyKey.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar el usuario.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={useId ? 'Editar usuario' : 'Nuevo usuario'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      loading={loading}
      saving={methods.formState.isSubmitting}
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <GenericFormSection fields={fields} />
      </FormProvider>
      {useId && !loading && (
        <Box sx={{ mt: 3 }}>
          <UserSignatureField useId={useId} />
        </Box>
      )}
    </BaseDialog>
  );
});

UserDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default UserDialog;
