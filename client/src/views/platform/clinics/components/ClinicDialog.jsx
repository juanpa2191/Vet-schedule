// Diálogo de clínica de la plataforma (ADR-0015, decisión 4; FRONTEND_STANDARD, "Anatomía de un diálogo"):
// forwardRef con newClinic() y editClinic(item). Al crear pide también el primer administrador y avisa a
// la página con la respuesta (trae la contraseña temporal). Clave de idempotencia nueva al abrir para
// crear; null al editar (DEC-016). Móvil primero (DEC-040): una columna y pantalla completa en el teléfono.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import { createClinicAPI, getClinicAPI, updateClinicAPI } from 'api/requests/clinicsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import FormSection from 'ui-component/forms/FormSection';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { CLINIC_EMPTY, CLINIC_FIELDS } from 'views/admin/clinicSettings/clinicFields';

const HALF = { xs: 12, sm: 6 };

const ADMIN_FIELDS = [
  {
    name: 'adminName',
    label: 'Nombre',
    grid: HALF,
    rules: { required: 'El nombre del administrador es requerido.', maxLength: { value: 100, message: 'Máximo 100 caracteres.' } }
  },
  {
    name: 'adminLastname',
    label: 'Apellido',
    grid: HALF,
    rules: { required: 'El apellido del administrador es requerido.', maxLength: { value: 100, message: 'Máximo 100 caracteres.' } }
  },
  {
    name: 'adminEmail',
    label: 'Correo',
    type: 'email',
    autoComplete: 'off',
    helperText: 'Con este correo entra por primera vez.',
    rules: {
      required: 'El correo del administrador es requerido.',
      pattern: { value: /^[^\s@]+@[^\s@]+$/, message: 'Correo inválido.' }
    }
  }
];

const EMPTY = { cliId: null, ...CLINIC_EMPTY, adminName: '', adminLastname: '', adminEmail: '' };

const clinicValues = (values) => ({
  name: values.name,
  taxId: values.taxId,
  address: values.address,
  city: values.city,
  phone: values.phone,
  email: values.email,
  timezone: values.timezone
});

const ClinicDialog = forwardRef(function ClinicDialog({ onSaved, onCreated }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const cliId = methods.watch('cliId');
  const editing = Boolean(cliId);

  useImperativeHandle(ref, () => ({
    newClinic() {
      idempotencyKey.current = newIdempotencyKey();
      methods.reset(EMPTY);
      setOpen(true);
    },
    async editClinic(item) {
      idempotencyKey.current = null;
      methods.reset({ ...EMPTY, cliId: item.cliId });
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await getClinicAPI(item.cliId);
        methods.reset({ ...EMPTY, ...clinicValues(data), email: data.email ?? '', cliId: data.cliId });
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar la clínica.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  const onSubmit = methods.handleSubmit(async (values) => {
    try {
      if (values.cliId) {
        const { data } = await updateClinicAPI({ cliId: values.cliId, ...clinicValues(values) });
        showSuccess(data.message);
        setOpen(false);
        onSaved();
        return;
      }
      // La misma clave en cada intento de este formulario, también tras corregir un error.
      const { data } = await createClinicAPI(
        { ...clinicValues(values), adminName: values.adminName, adminLastname: values.adminLastname, adminEmail: values.adminEmail },
        idempotencyKey.current
      );
      showSuccess(data.message);
      setOpen(false);
      onSaved();
      onCreated?.(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la clínica.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={editing ? 'Editar clínica' : 'Nueva clínica'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      loading={loading}
      saving={methods.formState.isSubmitting}
      maxWidth="md"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <FormSection title="Datos de la clínica">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={CLINIC_FIELDS} />
            </Grid>
          </FormSection>
          {!editing && (
            <FormSection title="Primer administrador">
              <Grid size={{ xs: 12 }}>
                <Typography variant="body2" color="text.secondary">
                  Se crea con el perfil Administrador de la clínica y una contraseña temporal que debe cambiar al entrar.
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <GenericFormSection fields={ADMIN_FIELDS} />
              </Grid>
            </FormSection>
          )}
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

ClinicDialog.propTypes = { onSaved: PropTypes.func.isRequired, onCreated: PropTypes.func };

export default ClinicDialog;
