// Sección WhatsApp de Datos de la clínica (ADR-0023, decisión 8): estado del número, número visible y
// fecha de conexión. El Administrador (permiso de conectar) conecta con el proveedor simulado, que se
// activa en un clic, y desconecta con confirmación: la clínica deja de recibir y enviar, y las
// conversaciones se conservan. El servidor normaliza el número como el móvil del propietario.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Chip, Grid, Stack, Typography } from '@mui/material';
import { connectWhatsappAccountAPI, disconnectWhatsappAccountAPI, getWhatsappAccountAPI } from 'api/requests/conversationsApi';
import useConfirm from 'hooks/useConfirm';
import SubCard from 'ui-component/cards/SubCard';
import ErrorState from 'ui-component/display/ErrorState';
import LabelValue from 'ui-component/display/LabelValue';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import Loader from 'ui-component/extended/Loader';
import { fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { ACCOUNT_STATE_COLORS, ACCOUNT_STATE_LABELS, DISCONNECT_CONFIRM_TEXT } from '../conversationsTerms';

const HALF = { xs: 12, sm: 6 };
const CONNECT_FIELDS = [
  {
    name: 'displayPhone',
    label: 'Número de WhatsApp de la clínica',
    grid: HALF,
    helperText: '10 dígitos, o con + y el indicativo del país.',
    rules: { required: 'Falta el número.', maxLength: { value: 20, message: 'Máximo 20 caracteres.' } }
  }
];

export default function WhatsappSettingsCard({ canManage = false }) {
  const confirm = useConfirm();
  const methods = useForm({ defaultValues: { displayPhone: '' } });
  const [account, setAccount] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await getWhatsappAccountAPI();
      setAccount(data);
      methods.reset({ displayPhone: data.displayPhone ?? '' });
      setStatus('ready');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo cargar la cuenta de WhatsApp.'));
      setStatus('error');
    }
  }, [methods]);

  useEffect(() => {
    load();
  }, [load]);

  const connect = methods.handleSubmit(async (values) => {
    setBusy(true);
    try {
      const { data } = await connectWhatsappAccountAPI({ displayPhone: values.displayPhone.trim() });
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo conectar WhatsApp.'));
    } finally {
      setBusy(false);
    }
  });

  const disconnect = async () => {
    const ok = await confirm({
      title: '¿Desconectar WhatsApp?',
      message: DISCONNECT_CONFIRM_TEXT,
      confirmText: 'Desconectar',
      tone: 'danger'
    });
    if (!ok) return;
    setBusy(true);
    try {
      const { data } = await disconnectWhatsappAccountAPI();
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo desconectar WhatsApp.'));
    } finally {
      setBusy(false);
    }
  };

  const providerLabel = account ? (account.providers?.find((p) => p.value === account.provider)?.label ?? account.provider) : null;

  return (
    <SubCard title="WhatsApp" sx={{ mt: 3 }}>
      {status === 'loading' && <Loader />}
      {status === 'error' && <ErrorState message={error} onRetry={load} />}
      {status === 'ready' && (
        <Stack spacing={2} data-testid="whatsapp-settings">
          <Typography variant="body2" color="text.secondary">
            Un número por clínica para la bandeja de WhatsApp y los recordatorios.
          </Typography>
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <Stack spacing={0.5}>
                <Typography variant="caption" color="text.secondary">
                  Estado
                </Typography>
                <Chip
                  label={ACCOUNT_STATE_LABELS[account.state] ?? account.state}
                  color={ACCOUNT_STATE_COLORS[account.state] ?? 'default'}
                  sx={{ alignSelf: 'flex-start' }}
                />
              </Stack>
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Número" value={account.displayPhone} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Conectado el" value={account.connected && account.connectedAt ? fDateTime(account.connectedAt) : null} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Proveedor" value={account.connected ? providerLabel : null} />
            </Grid>
          </Grid>
          {canManage && account.connected && (
            <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
              <Button color="error" variant="outlined" onClick={disconnect} disabled={busy} sx={{ minHeight: 44 }}>
                {busy ? 'Desconectando…' : 'Desconectar'}
              </Button>
            </Stack>
          )}
          {canManage && !account.connected && (
            <form onSubmit={connect} noValidate>
              <FormProvider {...methods}>
                <Stack spacing={2}>
                  <Alert severity="info">Por ahora se conecta con el envío simulado: los mensajes no salen a WhatsApp.</Alert>
                  <GenericFormSection fields={CONNECT_FIELDS} />
                  <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                    <Button type="submit" variant="contained" disabled={busy} sx={{ minHeight: 44 }}>
                      {busy ? 'Conectando…' : 'Conectar'}
                    </Button>
                  </Stack>
                </Stack>
              </FormProvider>
            </form>
          )}
        </Stack>
      )}
    </SubCard>
  );
}

WhatsappSettingsCard.propTypes = { canManage: PropTypes.bool };
