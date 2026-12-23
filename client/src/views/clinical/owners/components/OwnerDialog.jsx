// Alta y edición de propietario (ADR-0007). Al crear pide el consentimiento de datos: sin él no se
// crea (DOM-04). Un documento repetido ofrece abrir el propietario existente (DEC-036).
// Clave de idempotencia nueva al abrir para crear; null al editar (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Grid, Stack, Typography } from '@mui/material';
import { searchMunicipalitiesAPI } from 'api/requests/municipalitiesApi';
import { getOwnerAPI, saveOwnerAPI } from 'api/requests/ownersApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import CheckboxField from 'ui-component/forms/CheckboxField';
import DateField from 'ui-component/forms/DateField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import FormSection from 'ui-component/forms/FormSection';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { PERSON_TYPE_OPTIONS } from 'views/billing/billingTerms';
import { CONSENT_METHOD_OPTIONS, DOCUMENT_TYPE_OPTIONS } from '../ownerTerms';

const HALF = { xs: 12, sm: 6 };
const required = (message) => ({ required: message });
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });

const IDENTITY_FIELDS = [
  { name: 'documentNumber', label: 'Número de documento', grid: HALF, rules: { ...required('Falta el número de documento.'), ...max(20) } },
  { name: 'name', label: 'Nombre o razón social', rules: { ...required('Falta el nombre.'), ...max(150) } }
];
const CONTACT_FIELDS = [
  {
    name: 'mobile',
    label: 'Móvil',
    grid: HALF,
    helperText: '10 dígitos, o con + y el indicativo del país.',
    rules: required('Falta el móvil.')
  },
  { name: 'email', label: 'Correo (opcional)', type: 'email', grid: HALF, rules: max(150) },
  { name: 'phone', label: 'Teléfono fijo (opcional)', grid: HALF, rules: max(30) },
  { name: 'city', label: 'Ciudad (opcional)', grid: HALF, rules: max(100) },
  { name: 'address', label: 'Dirección (opcional)', rules: max(200) },
  { name: 'contactName', label: 'Contacto autorizado (opcional)', grid: HALF, rules: max(150) },
  { name: 'contactPhone', label: 'Teléfono del contacto (opcional)', grid: HALF, rules: max(30) }
];

const EMPTY = {
  ownId: null,
  documentType: 'CC',
  documentNumber: '',
  name: '',
  mobile: '',
  email: '',
  phone: '',
  city: '',
  address: '',
  contactName: '',
  contactPhone: '',
  personType: null,
  munId: null,
  consent: { method: 'PAPER_SIGNED', acceptedAt: null, channels: { email: false, sms: false, whatsapp: false } }
};

const toForm = (data) => ({
  ...EMPTY,
  ownId: data.ownId,
  documentType: data.documentType,
  documentNumber: data.documentNumber,
  name: data.name,
  mobile: data.mobile,
  email: data.email ?? '',
  phone: data.phone ?? '',
  city: data.city ?? '',
  address: data.address ?? '',
  contactName: data.contactName ?? '',
  contactPhone: data.contactPhone ?? '',
  personType: data.personType ?? null,
  munId: data.munId ?? null
});

const OwnerDialog = forwardRef(function OwnerDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [duplicate, setDuplicate] = useState(null);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const editing = Boolean(methods.watch('ownId'));
  // Municipio guardado del propietario: el buscador lo muestra aunque la búsqueda no lo traiga.
  const [currentMunicipality, setCurrentMunicipality] = useState(null);
  const loadMunicipalities = useCallback(
    async (search) => {
      const found = await searchMunicipalitiesAPI(search);
      const current = currentMunicipality;
      return current && !search && !found.some((option) => option.value === current.value) ? [current, ...found] : found;
    },
    [currentMunicipality]
  );

  const editItem = async (row) => {
    idempotencyKey.current = null;
    setDuplicate(null);
    methods.reset({ ...EMPTY, ownId: row.ownId });
    setOpen(true);
    setLoading(true);
    try {
      const { data } = await getOwnerAPI(row.ownId);
      setCurrentMunicipality(data.munId ? { value: data.munId, label: data.municipalityName ?? '' } : null);
      methods.reset(toForm(data));
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar el propietario.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    newItem() {
      idempotencyKey.current = newIdempotencyKey();
      setDuplicate(null);
      setCurrentMunicipality(null);
      methods.reset(EMPTY);
      setOpen(true);
    },
    editItem
  }));

  const onSubmit = methods.handleSubmit(async ({ consent, ...values }) => {
    setDuplicate(null);
    try {
      const { data } = await saveOwnerAPI(editing ? values : { ...values, consent }, idempotencyKey.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      const existing = err?.response?.status === 409 ? err.response.data?.data : null;
      if (existing?.ownId) setDuplicate(existing);
      else showError(apiErrorMessage(err, 'No se pudo guardar el propietario.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={editing ? 'Editar propietario' : 'Nuevo propietario'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      loading={loading}
      saving={methods.formState.isSubmitting}
      maxWidth="md"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          {duplicate && (
            <Alert
              severity="warning"
              action={
                <Button color="inherit" size="small" onClick={() => editItem(duplicate)}>
                  Abrir propietario
                </Button>
              }
            >
              Ya existe un propietario con ese documento: {duplicate.name}.
            </Alert>
          )}
          <FormSection title="Identificación">
            <Grid size={HALF}>
              <SearchSelect
                name="documentType"
                label="Tipo de documento"
                options={DOCUMENT_TYPE_OPTIONS}
                rules={required('Falta el tipo de documento.')}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={IDENTITY_FIELDS} />
            </Grid>
          </FormSection>
          <FormSection title="Contacto">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={CONTACT_FIELDS} />
            </Grid>
          </FormSection>
          <FormSection title="Datos para facturar (opcional)">
            <Grid size={{ xs: 12 }}>
              <Typography variant="body2" color="text.secondary">
                Para emitirle factura electrónica a su nombre hacen falta el correo, el tipo de persona y el municipio.
              </Typography>
            </Grid>
            <Grid size={HALF}>
              <SearchSelect name="personType" label="Tipo de persona" options={PERSON_TYPE_OPTIONS} />
            </Grid>
            <Grid size={HALF}>
              <SearchSelect name="munId" label="Municipio" loadOptions={loadMunicipalities} noOptionsText="Escribe el nombre del municipio" />
            </Grid>
          </FormSection>
          {!editing && (
            <FormSection title="Autorización de datos (Ley 1581)">
              <Grid size={{ xs: 12 }}>
                <Typography variant="body2" color="text.secondary">
                  Sin la autorización no se puede registrar al propietario. Los canales dicen por dónde acepta que lo contacten.
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <RadioGroupField
                  name="consent.method"
                  label="Cómo la dio"
                  options={CONSENT_METHOD_OPTIONS}
                  rules={required('Indica cómo dio la autorización.')}
                />
              </Grid>
              <Grid size={HALF}>
                <DateField name="consent.acceptedAt" label="Fecha de aceptación" helperText="Vacía: hoy." disableFuture />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <CheckboxField name="consent.channels.email" label="Correo" />
                  <CheckboxField name="consent.channels.sms" label="SMS" />
                  <CheckboxField name="consent.channels.whatsapp" label="WhatsApp" />
                </Stack>
              </Grid>
            </FormSection>
          )}
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

OwnerDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default OwnerDialog;
