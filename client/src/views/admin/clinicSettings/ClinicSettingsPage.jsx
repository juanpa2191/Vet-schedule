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
import ReminderSettingsCard from 'views/clinical/reminders/components/ReminderSettingsCard';
import WhatsappSettingsCard from 'views/clinical/conversations/components/WhatsappSettingsCard';
import { CLINIC_EMPTY, CLINIC_FIELDS } from './clinicFields';

// Solo de "Datos de la clínica" (ADR-0016, decisión 10): con cuántos días de anticipación un lote del
// inventario aparece "por vencer"; y (ADR-0021, decisión 3) los días que suma la próxima desparasitación
// sugerida. La plataforma no los edita.
const EMPTY = { ...CLINIC_EMPTY, inventoryExpiryDays: '60', dewormInternalDays: '90', dewormExternalDays: '30' };
const daysRule = (min) => ({
  required: 'Faltan los días.',
  validate: (value) => (/^\d{1,3}$/.test(String(value).trim()) && Number(value) >= min && Number(value) <= 365) || `Escribe un número de ${min} a 365.`
});
const FIELDS = [
  ...CLINIC_FIELDS,
  {
    name: 'inventoryExpiryDays',
    label: 'Días de aviso de vencimiento',
    grid: { xs: 12, sm: 6 },
    helperText: 'Un lote del inventario aparece "por vencer" esta cantidad de días antes.',
    rules: daysRule(1)
  },
  {
    name: 'dewormInternalDays',
    label: 'Días de desparasitación interna',
    grid: { xs: 12, sm: 6 },
    helperText: 'La próxima interna se sugiere esta cantidad de días después (7 a 365).',
    rules: daysRule(7)
  },
  {
    name: 'dewormExternalDays',
    label: 'Días de desparasitación externa',
    grid: { xs: 12, sm: 6 },
    helperText: 'La próxima externa se sugiere esta cantidad de días después (7 a 365).',
    rules: daysRule(7)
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
      methods.reset({
        ...EMPTY,
        ...data,
        email: data.email ?? '',
        inventoryExpiryDays: String(data.inventoryExpiryDays ?? 60),
        dewormInternalDays: String(data.dewormInternalDays ?? 90),
        dewormExternalDays: String(data.dewormExternalDays ?? 30)
      });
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
      const { data } = await saveClinicSettingsAPI({
        ...values,
        inventoryExpiryDays: Number(values.inventoryExpiryDays),
        dewormInternalDays: Number(values.dewormInternalDays),
        dewormExternalDays: Number(values.dewormExternalDays)
      });
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudieron guardar los datos de la clínica.'));
    }
  });

  return (
    <MainCard icon={StoreIcon} title="Datos de la clínica" description="Salen en la fórmula médica y definen la zona horaria de la agenda." hideTitleOnMobile>
      {status === 'loading' && <Loader />}
      {status === 'error' && <ErrorState message={error} onRetry={load} />}
      {status === 'ready' && (
        <form onSubmit={onSubmit} noValidate>
          <FormProvider {...methods}>
            <GenericFormSection fields={FIELDS} disabled={!canEdit} />
          </FormProvider>
          <Stack
            direction={{ xs: 'column-reverse', sm: 'row' }}
            spacing={2}
            sx={{ mt: 3, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
          >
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
      {status === 'ready' && canDo('clinical.conversations.view') && <WhatsappSettingsCard canManage={canDo('clinical.conversations.settings')} />}
      {status === 'ready' && canDo('clinical.reminders.settings') && <ReminderSettingsCard />}
    </MainCard>
  );
}
