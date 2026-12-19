// Datos de la clínica (ADR-0005, decisión 1): los que salen en la fórmula médica y la zona horaria con
// que se muestran las fechas. Una sola clínica en la v1: se edita, no se crea ni se elimina.
// Móvil primero (DEC-040): una columna a 375 px; dos columnas desde tableta.
import { useCallback, useEffect, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Button, Stack, Typography } from '@mui/material';
import StoreIcon from '@mui/icons-material/Store';
import { getClinicSettingsAPI, saveClinicSettingsAPI } from 'api/requests/clinicSettingsApi';
import useCanDo from 'hooks/useCanDo';
import MainCard from 'ui-component/cards/MainCard';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import Loader from 'ui-component/extended/Loader';
import ErrorState from 'ui-component/display/ErrorState';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const EMPTY = { name: '', taxId: '', address: '', city: '', phone: '', email: '', timezone: 'America/Bogota' };
const HALF = { xs: 12, sm: 6 };

const TIMEZONES = ['America/Bogota', 'America/Lima', 'America/Guayaquil', 'America/Panama', 'America/Caracas', 'America/Mexico_City', 'UTC'];

const FIELDS = [
  { name: 'name', label: 'Nombre de la clínica', rules: { required: 'El nombre es requerido.', maxLength: { value: 150, message: 'Máximo 150 caracteres.' } } },
  {
    name: 'taxId',
    label: 'NIT',
    grid: HALF,
    helperText: 'Con el dígito de verificación: 900123456-8',
    rules: {
      required: 'El NIT es requerido.',
      pattern: { value: /^\d{6,15}-\d$/, message: 'Usa el formato 900123456-8.' }
    }
  },
  { name: 'phone', label: 'Teléfono', grid: HALF, rules: { required: 'El teléfono es requerido.', maxLength: { value: 30, message: 'Máximo 30 caracteres.' } } },
  { name: 'address', label: 'Dirección', rules: { required: 'La dirección es requerida.', maxLength: { value: 200, message: 'Máximo 200 caracteres.' } } },
  { name: 'city', label: 'Ciudad', grid: HALF, rules: { required: 'La ciudad es requerida.', maxLength: { value: 100, message: 'Máximo 100 caracteres.' } } },
  {
    name: 'email',
    label: 'Correo (opcional)',
    type: 'email',
    grid: HALF,
    rules: { validate: (value) => !value || /^[^\s@]+@[^\s@]+$/.test(value) || 'Correo inválido.' }
  },
  {
    name: 'timezone',
    label: 'Zona horaria',
    type: 'select',
    grid: HALF,
    options: TIMEZONES.map((zone) => ({ value: zone, label: zone })),
    helperText: 'Con ella se muestran las fechas y se decide qué es "hoy" en la agenda.',
    rules: { required: 'La zona horaria es requerida.' }
  }
];

export default function ClinicSettingsPage() {
  const canDo = useCanDo();
  const canEdit = canDo('admin.clinicSettings.edit');
  const methods = useForm({ defaultValues: EMPTY });
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [lastChange, setLastChange] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const { data } = await getClinicSettingsAPI();
      methods.reset({ ...EMPTY, ...data, email: data.email ?? '' });
      setLastChange(data.updatedByName ? { by: data.updatedByName, at: data.updatedAt } : null);
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudieron cargar los datos de la clínica.'));
      setStatus('error');
    }
  }, [methods]);

  useEffect(() => {
    load();
  }, [load]);

  const onSubmit = methods.handleSubmit(async (values) => {
    try {
      const { data } = await saveClinicSettingsAPI(values);
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudieron guardar los datos de la clínica.'));
    }
  });

  return (
    <MainCard icon={StoreIcon} title="Datos de la clínica" description="Salen en la fórmula médica y definen la zona horaria de la agenda.">
      {status === 'loading' && <Loader />}
      {status === 'error' && <ErrorState message={error} onRetry={load} />}
      {status === 'ready' && (
        <form onSubmit={onSubmit} noValidate>
          <FormProvider {...methods}>
            <GenericFormSection fields={FIELDS} disabled={!canEdit} />
          </FormProvider>
          <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={2} sx={{ mt: 3, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              {lastChange ? `Último cambio: ${lastChange.by}, ${new Date(lastChange.at).toLocaleString('es-CO')}` : ' '}
            </Typography>
            {canEdit && (
              <Button type="submit" variant="contained" disabled={methods.formState.isSubmitting} sx={{ minHeight: 44 }}>
                Guardar cambios
              </Button>
            )}
          </Stack>
        </form>
      )}
    </MainCard>
  );
}
