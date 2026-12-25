// Configuración de los recordatorios en la pantalla de la clínica (ADR-0018, decisión 10): canales,
// canal preferido, cuándo sale cada aviso, ventana de envío y credenciales del servicio (cifradas, nunca
// vuelven). Activar exige una prueba de envío exitosa al correo o al teléfono de la clínica.
import { useCallback, useEffect, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Alert, Button, Grid, Stack, Typography } from '@mui/material';
import { getReminderSettingsAPI, saveReminderSettingsAPI, sendTestReminderAPI } from 'api/requests/remindersApi';
import SubCard from 'ui-component/cards/SubCard';
import ErrorState from 'ui-component/display/ErrorState';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import Loader from 'ui-component/extended/Loader';
import NumberField from 'ui-component/forms/NumberField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SwitchField from 'ui-component/forms/SwitchField';
import { fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { CHANNEL_LABELS, CHANNEL_OPTIONS } from '../remindersTerms';

const HALF = { xs: 12, sm: 6 };
const WINDOW_FIELDS = [
  { name: 'windowStart', label: 'Enviar desde', type: 'time', grid: HALF, rules: { required: 'Falta la hora.' } },
  { name: 'windowEnd', label: 'Enviar hasta', type: 'time', grid: HALF, rules: { required: 'Falta la hora.' } }
];
const CREDENTIAL_FIELDS = [
  {
    name: 'credentials',
    label: 'Credenciales del servicio (JSON, opcional)',
    type: 'textarea',
    helperText: 'Vacío conserva las guardadas. Con el envío simulado no hacen falta.'
  }
];

const toForm = (data) => ({
  enabled: data.enabled,
  emailEnabled: data.emailEnabled,
  whatsappEnabled: data.whatsappEnabled,
  preferredChannel: data.preferredChannel ?? '',
  appointmentHours: String(data.appointmentHours),
  vaccineDays: String(data.vaccineDays),
  windowStart: data.windowStart,
  windowEnd: data.windowEnd,
  credentials: ''
});

export default function ReminderSettingsCard() {
  const methods = useForm();
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [testing, setTesting] = useState(false);
  const [emailEnabled, whatsappEnabled] = useWatch({ control: methods.control, name: ['emailEnabled', 'whatsappEnabled'] });

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const { data } = await getReminderSettingsAPI();
      methods.reset(toForm(data));
      setInfo(data);
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo cargar la configuración de recordatorios.'));
      setStatus('error');
    }
  }, [methods]);

  useEffect(() => {
    load();
  }, [load]);

  const save = methods.handleSubmit(async (values) => {
    const channels = [values.emailEnabled && 'EMAIL', values.whatsappEnabled && 'WHATSAPP'].filter(Boolean);
    const preferred = channels.includes(values.preferredChannel) ? values.preferredChannel : (channels[0] ?? null);
    const params = {
      enabled: values.enabled,
      emailEnabled: values.emailEnabled,
      whatsappEnabled: values.whatsappEnabled,
      preferredChannel: preferred,
      appointmentHours: Number(values.appointmentHours),
      vaccineDays: Number(values.vaccineDays),
      windowStart: values.windowStart,
      windowEnd: values.windowEnd,
      ...(values.credentials.trim() ? { credentials: values.credentials.trim() } : {})
    };
    try {
      const { data } = await saveReminderSettingsAPI(params);
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la configuración de recordatorios.'));
    }
  });

  const test = async (channel) => {
    setTesting(true);
    try {
      const { data } = await sendTestReminderAPI(channel);
      if (data.ok) showSuccess(data.message);
      else showError(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo hacer la prueba.'));
    } finally {
      setTesting(false);
    }
  };

  const channelOptions = CHANNEL_OPTIONS.filter((option) => (option.value === 'EMAIL' ? emailEnabled : whatsappEnabled));

  return (
    <SubCard title="Recordatorios a los propietarios" sx={{ mt: 3 }}>
      {status === 'loading' && <Loader />}
      {status === 'error' && <ErrorState message={error} onRetry={load} />}
      {status === 'ready' && (
        <form onSubmit={save} noValidate>
          <FormProvider {...methods}>
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Citas y próximas vacunas, solo por los canales que cada propietario autorizó. Envío: {info.providers?.find((p) => p.value === info.provider)?.label ?? info.provider}.
              </Typography>
              <Grid container spacing={2}>
                <Grid size={HALF}>
                  <SwitchField name="emailEnabled" label="Correo" />
                </Grid>
                <Grid size={HALF}>
                  <SwitchField name="whatsappEnabled" label="WhatsApp" />
                </Grid>
                {channelOptions.length > 1 && (
                  <Grid size={{ xs: 12 }}>
                    <RadioGroupField name="preferredChannel" label="Canal preferido" options={channelOptions} />
                  </Grid>
                )}
                <Grid size={HALF}>
                  <NumberField name="appointmentHours" label="Aviso de cita" min={2} max={72} helperText="Horas antes (2 a 72)" rules={{ required: 'Faltan las horas.' }} />
                </Grid>
                <Grid size={HALF}>
                  <NumberField name="vaccineDays" label="Aviso de vacuna" min={1} max={30} helperText="Días antes (1 a 30)" rules={{ required: 'Faltan los días.' }} />
                </Grid>
              </Grid>
              <GenericFormSection fields={WINDOW_FIELDS} />
              <GenericFormSection fields={CREDENTIAL_FIELDS} />
              <Stack spacing={1}>
                {info.testedAt ? (
                  <Alert severity="success">Última prueba exitosa: {fDateTime(info.testedAt)}.</Alert>
                ) : (
                  <Alert severity="warning">Guarda los canales y haz una prueba de envío antes de activar los recordatorios.</Alert>
                )}
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {info.emailEnabled && (
                    <Button variant="outlined" onClick={() => test('EMAIL')} disabled={testing}>
                      Probar {CHANNEL_LABELS.EMAIL.toLowerCase()} ({info.clinicEmail ?? 'sin correo'})
                    </Button>
                  )}
                  {info.whatsappEnabled && (
                    <Button variant="outlined" onClick={() => test('WHATSAPP')} disabled={testing}>
                      Probar {CHANNEL_LABELS.WHATSAPP} ({info.clinicPhone})
                    </Button>
                  )}
                </Stack>
              </Stack>
              <SwitchField name="enabled" label="Recordatorios activos" helperText="Apagados, no se crea ni se envía ningún aviso." />
              <Button type="submit" variant="contained" disabled={methods.formState.isSubmitting} sx={{ alignSelf: { sm: 'flex-start' }, minHeight: 44 }}>
                Guardar recordatorios
              </Button>
            </Stack>
          </FormProvider>
        </form>
      )}
    </SubCard>
  );
}
