// Diálogo de perfil (FRONTEND_STANDARD, "Anatomía de un diálogo"): forwardRef con newProfile() y
// editProfile(item). Clave de idempotencia nueva al abrir para crear; null al editar (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { getProfileAPI, saveProfileAPI } from 'api/requests/profilesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const FIELDS = [
  {
    name: 'name',
    label: 'Nombre',
    rules: { required: 'El nombre es requerido.', maxLength: { value: 100, message: 'Máximo 100 caracteres.' } }
  },
  { name: 'description', label: 'Descripción', type: 'textarea', rules: { maxLength: { value: 255, message: 'Máximo 255 caracteres.' } } }
];
const EMPTY = { proId: null, name: '', description: '' };

const ProfileDialog = forwardRef(function ProfileDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const proId = methods.watch('proId');

  useImperativeHandle(ref, () => ({
    newProfile() {
      idempotencyKey.current = newIdempotencyKey();
      methods.reset(EMPTY);
      setOpen(true);
    },
    async editProfile(item) {
      idempotencyKey.current = null;
      methods.reset({ ...EMPTY, proId: item.proId });
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await getProfileAPI(item.proId);
        methods.reset({ proId: data.proId, name: data.name, description: data.description ?? '' });
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar el perfil.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  const onSubmit = methods.handleSubmit(async (values) => {
    try {
      // La misma clave en cada intento de este formulario, también tras corregir un error.
      const { data } = await saveProfileAPI(values, idempotencyKey.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar el perfil.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={proId ? 'Editar perfil' : 'Nuevo perfil'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      loading={loading}
      saving={methods.formState.isSubmitting}
    >
      <FormProvider {...methods}>
        <GenericFormSection fields={FIELDS} />
      </FormProvider>
    </BaseDialog>
  );
});

ProfileDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default ProfileDialog;
