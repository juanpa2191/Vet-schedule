// Facturación (ADR-0017, decisiones 9 a 11 y 15): datos fiscales de la clínica, modo del documento
// (recibo interno o factura electrónica), proveedor tecnológico con sus credenciales cifradas, prueba
// de conexión y numeraciones de la DIAN. Volver del modo electrónico al interno lo hace la plataforma.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RequestQuoteIcon from '@mui/icons-material/RequestQuote';
import { getBillingSettingsAPI, saveBillingSettingsAPI, saveProviderCredentialsAPI, testProviderConnectionAPI } from 'api/requests/billingSettingsApi';
import { searchMunicipalitiesAPI } from 'api/requests/municipalitiesApi';
import useCanDo from 'hooks/useCanDo';
import MainCard from 'ui-component/cards/MainCard';
import SubCard from 'ui-component/cards/SubCard';
import Spinner from 'ui-component/display/Spinner';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import SwitchField from 'ui-component/forms/SwitchField';
import TextInput from 'ui-component/forms/TextInput';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ResolutionDialog from './components/ResolutionDialog';
import { DOC_MODE_LABELS, PERSON_TYPE_OPTIONS } from '../billingTerms';

const HALF = { xs: 12, sm: 6 };
const MODE_OPTIONS = Object.entries(DOC_MODE_LABELS).map(([value, label]) => ({ value, label }));
const RESOLUTION_LABELS = { RECEIPT: 'Recibos de caja', INTERNAL_CREDIT_NOTE: 'Notas crédito internas', INVOICE: 'Facturas electrónicas', CREDIT_NOTE: 'Notas crédito electrónicas' };

const toForm = (data) => ({
  mode: data.mode,
  legalName: data.legalName ?? '',
  personType: data.personType,
  vatResponsible: data.vatResponsible,
  taxResponsibilities: data.taxResponsibilities ?? [],
  munId: data.munId,
  address: data.address ?? '',
  email: data.email ?? '',
  provider: data.provider
});

const resolutionText = (r) =>
  [
    r.resolutionNumber ? `Resolución ${r.resolutionNumber}` : null,
    `${r.prefix} ${r.from} a ${r.to}`,
    r.validTo ? `vigente ${fDateOnly(r.validFrom)} a ${fDateOnly(r.validTo)}` : null,
    r.active && r.nextNumber ? `siguiente ${r.prefix}-${r.nextNumber}` : null
  ]
    .filter(Boolean)
    .join(' · ');

const credentialsText = (settings) => {
  const loaded = settings.hasCredentials ? `Cargadas el ${fDateTime(settings.credentialsAt)}. Se guardan cifradas y no se muestran.` : 'Sin credenciales.';
  if (!settings.testedAt) return loaded;
  return `${loaded} Última prueba: ${fDateTime(settings.testedAt)}, ${settings.testOk ? 'correcta' : 'fallida'}.`;
};

export default function BillingSettingsPage() {
  const canDo = useCanDo();
  const canEdit = canDo('billing.settings.edit');
  const [settings, setSettings] = useState(null);
  const [municipality, setMunicipality] = useState(null);
  const resolutionDialog = useRef(null);
  const methods = useForm({ defaultValues: { mode: 'INTERNAL', taxResponsibilities: [] } });
  const credentials = useForm({ defaultValues: { json: '' } });

  const load = useCallback(async () => {
    try {
      const { data } = await getBillingSettingsAPI();
      setSettings(data);
      setMunicipality(data.munId ? { value: data.munId, label: data.municipalityName ?? '' } : null);
      methods.reset(toForm(data));
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la configuración de facturación.'));
    }
  }, [methods]);

  useEffect(() => {
    load();
  }, [load]);

  const loadMunicipalities = useCallback(
    async (search) => {
      const found = await searchMunicipalitiesAPI(search);
      return municipality && !search && !found.some((option) => option.value === municipality.value) ? [municipality, ...found] : found;
    },
    [municipality]
  );

  const save = methods.handleSubmit(async (values) => {
    try {
      const { data } = await saveBillingSettingsAPI({ ...values, legalName: values.legalName.trim() || null, address: values.address.trim() || null, email: values.email.trim() || null });
      showSuccess(data.message);
      load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la configuración.'));
    }
  });

  const saveCredentials = credentials.handleSubmit(async ({ json }) => {
    let parsed = null;
    if (json.trim()) {
      try {
        parsed = JSON.parse(json);
      } catch {
        showError('Las credenciales deben ser un JSON válido, por ejemplo {"token": "…"}.');
        return;
      }
    }
    try {
      const { data } = await saveProviderCredentialsAPI(parsed);
      showSuccess(data.message);
      credentials.reset({ json: '' });
      load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudieron guardar las credenciales.'));
    }
  });

  const test = async () => {
    try {
      const { data } = await testProviderConnectionAPI();
      if (data.ok) showSuccess(data.message);
      else showError(data.message);
      load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo probar la conexión.'));
    }
  };

  if (!settings) {
    return (
      <MainCard icon={RequestQuoteIcon} title="Facturación" hideTitleOnMobile>
        <Spinner />
      </MainCard>
    );
  }

  const electronic = settings.mode === 'ELECTRONIC';
  return (
    <MainCard icon={RequestQuoteIcon} title="Facturación" description="Datos fiscales, recibo o factura electrónica, proveedor y numeraciones de la DIAN." hideTitleOnMobile>
      <Stack spacing={2}>
        <Alert severity={electronic ? 'success' : 'info'}>
          {electronic
            ? 'La clínica emite factura electrónica: cada cobro se envía al proveedor y la DIAN la valida.'
            : 'La clínica emite recibo de caja interno. Para facturar electrónicamente completa los datos, el proveedor, las numeraciones y la prueba de conexión.'}
        </Alert>
        <FormProvider {...methods}>
          <SubCard title="Datos fiscales y modo">
            <Grid container spacing={2}>
              <Grid size={{ xs: 12 }}>
                <RadioGroupField name="mode" label="Documento de venta" options={MODE_OPTIONS} disabled={!canEdit || electronic} />
              </Grid>
              <Grid size={HALF}>
                <TextInput name="legalName" label="Razón social o nombre" maxLength={150} />
              </Grid>
              <Grid size={HALF}>
                <SearchSelect name="personType" label="Tipo de persona" options={PERSON_TYPE_OPTIONS} />
              </Grid>
              <Grid size={HALF}>
                <SearchSelect name="taxResponsibilities" label="Responsabilidades fiscales (RUT)" options={settings.taxResponsibilityOptions} multiple />
              </Grid>
              <Grid size={HALF}>
                <SwitchField name="vatResponsible" label="Responsable de IVA" helperText="Si no lo es, los precios no discriminan IVA." />
              </Grid>
              <Grid size={HALF}>
                <SearchSelect name="munId" label="Municipio" loadOptions={loadMunicipalities} noOptionsText="Escribe el nombre del municipio" />
              </Grid>
              <Grid size={HALF}>
                <TextInput name="address" label="Dirección fiscal" maxLength={200} />
              </Grid>
              <Grid size={HALF}>
                <TextInput name="email" label="Correo de facturación" type="email" maxLength={150} />
              </Grid>
              <Grid size={HALF}>
                <SearchSelect name="provider" label="Proveedor tecnológico" options={settings.providers} helperText="Hoy solo el simulado: el real queda por elegir." />
              </Grid>
            </Grid>
            {settings.missingForElectronic.length > 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Para facturar electrónicamente falta {settings.missingForElectronic.join(', ')}.
              </Typography>
            )}
            {canEdit && (
              <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 2 }}>
                <Button variant="contained" onClick={save} disabled={methods.formState.isSubmitting}>
                  Guardar
                </Button>
              </Stack>
            )}
          </SubCard>
        </FormProvider>

        <SubCard title="Credenciales del proveedor">
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">
              {credentialsText(settings)}
            </Typography>
            {canEdit && (
              <FormProvider {...credentials}>
                <TextInput name="json" label='Credenciales en JSON (simulado: {"simulate": "accept"})' type="textarea" maxLength={2000} />
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                  <Button variant="outlined" onClick={saveCredentials}>
                    Guardar credenciales
                  </Button>
                  <Button variant="contained" onClick={test}>
                    Probar conexión
                  </Button>
                </Stack>
              </FormProvider>
            )}
          </Stack>
        </SubCard>

        <SubCard
          title="Numeraciones"
          action={
            canEdit && (
              <Button size="small" startIcon={<AddIcon />} onClick={() => resolutionDialog.current.open()}>
                Nueva numeración
              </Button>
            )
          }
        >
          <List dense disablePadding>
            {settings.resolutions.map((resolution) => (
              <ListItem key={resolution.irsId} disableGutters>
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <span>{RESOLUTION_LABELS[resolution.docType] ?? resolution.docType}</span>
                      <Chip size="small" color={resolution.active ? 'success' : 'default'} label={resolution.active ? 'Activa' : 'Reemplazada'} />
                    </Stack>
                  }
                  secondary={[resolutionText(resolution), ...resolution.warnings].join(' · ')}
                />
              </ListItem>
            ))}
          </List>
        </SubCard>
      </Stack>
      <ResolutionDialog ref={resolutionDialog} onSaved={load} />
    </MainCard>
  );
}
