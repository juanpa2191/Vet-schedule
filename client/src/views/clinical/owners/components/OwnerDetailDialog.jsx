// Ficha del propietario (ADR-0007): datos, autorización de datos vigente con su historia y sus
// mascotas. Con el permiso de consentimiento se registra uno nuevo (cambia canales) o se revoca.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Button, Chip, Divider, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { getOwnerAPI, revokeConsentAPI, saveConsentAPI } from 'api/requests/ownersApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import LabelValue from 'ui-component/display/LabelValue';
import CheckboxField from 'ui-component/forms/CheckboxField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SubCard from 'ui-component/cards/SubCard';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ConversationLinkButton from 'views/clinical/conversations/components/ConversationLinkButton';
import { CONSENT_METHOD_OPTIONS, consentSummary, DOCUMENT_TYPE_OPTIONS, methodLabel } from '../ownerTerms';

const HALF = { xs: 12, sm: 6 };
const NEW_CONSENT = { method: 'PAPER_SIGNED', channels: { email: false, sms: false, whatsapp: false } };
const REASON_FIELDS = [
  { name: 'reason', label: 'Motivo', rules: { required: 'Falta el motivo.', maxLength: { value: 255, message: 'Máximo 255 caracteres.' } } }
];

const documentLabel = (owner) =>
  `${DOCUMENT_TYPE_OPTIONS.find((o) => o.value === owner.documentType)?.label ?? owner.documentType} ${owner.documentNumber}`;

function ConsentForm({ mode, onCancel, onDone, ownId }) {
  const methods = useForm({ defaultValues: mode === 'new' ? NEW_CONSENT : { reason: '' } });
  const submit = methods.handleSubmit(async (values) => {
    try {
      const { data } = mode === 'new' ? await saveConsentAPI({ ownId, ...values }) : await revokeConsentAPI(ownId, values.reason);
      showSuccess(data.message);
      onDone();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la autorización.'));
    }
  });
  return (
    <FormProvider {...methods}>
      <Stack spacing={1.5} sx={{ mt: 1 }}>
        {mode === 'new' ? (
          <>
            <RadioGroupField
              name="method"
              label="Cómo la dio"
              options={CONSENT_METHOD_OPTIONS}
              rules={{ required: 'Indica cómo dio la autorización.' }}
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <CheckboxField name="channels.email" label="Correo" />
              <CheckboxField name="channels.sms" label="SMS" />
              <CheckboxField name="channels.whatsapp" label="WhatsApp" />
            </Stack>
          </>
        ) : (
          <GenericFormSection fields={REASON_FIELDS} />
        )}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <Button onClick={onCancel}>Cancelar</Button>
          <Button
            variant="contained"
            color={mode === 'new' ? 'primary' : 'error'}
            onClick={submit}
            disabled={methods.formState.isSubmitting}
          >
            {mode === 'new' ? 'Registrar' : 'Revocar'}
          </Button>
        </Stack>
      </Stack>
    </FormProvider>
  );
}

ConsentForm.propTypes = {
  mode: PropTypes.oneOf(['new', 'revoke']).isRequired,
  onCancel: PropTypes.func.isRequired,
  onDone: PropTypes.func.isRequired,
  ownId: PropTypes.string.isRequired
};

// open(row, onChanged): `onChanged` recarga el listado después de un cambio de autorización.
const OwnerDetailDialog = forwardRef(function OwnerDetailDialog(_props, ref) {
  const canDo = useCanDo();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [owner, setOwner] = useState(null);
  const [form, setForm] = useState(null);
  const onChanged = useRef(null);

  const load = async (ownId) => {
    setLoading(true);
    try {
      const { data } = await getOwnerAPI(ownId);
      setOwner(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar el propietario.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(row, changed) {
      onChanged.current = changed ?? null;
      setOwner(null);
      setForm(null);
      setOpen(true);
      load(row.ownId);
    }
  }));

  const afterConsent = () => {
    setForm(null);
    load(owner.ownId);
    onChanged.current?.();
  };

  const canConsent = canDo('clinical.owners.consent');

  return (
    <BaseDialog
      open={open}
      title={owner?.name ?? 'Propietario'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => event.preventDefault()}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {owner && (
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <LabelValue label="Documento" value={documentLabel(owner)} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Móvil" value={owner.mobile} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Correo" value={owner.email} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Teléfono fijo" value={owner.phone} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Dirección" value={[owner.address, owner.city].filter(Boolean).join(', ')} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Contacto autorizado" value={[owner.contactName, owner.contactPhone].filter(Boolean).join(' · ')} />
            </Grid>
          </Grid>
          <ConversationLinkButton ownId={owner.ownId} />

          <SubCard title="Autorización de datos">
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
            >
              <Chip color={owner.consent ? 'success' : 'warning'} label={consentSummary(owner.consent)} />
              {canConsent && !form && (
                <Stack direction="row" spacing={1}>
                  <Button size="small" onClick={() => setForm('new')}>
                    Registrar nueva
                  </Button>
                  {owner.consent && (
                    <Button size="small" color="error" onClick={() => setForm('revoke')}>
                      Revocar
                    </Button>
                  )}
                </Stack>
              )}
            </Stack>
            {form && <ConsentForm key={form} mode={form} ownId={owner.ownId} onCancel={() => setForm(null)} onDone={afterConsent} />}
            <Divider sx={{ my: 1.5 }} />
            <List dense disablePadding>
              {owner.consents.map((consent) => (
                <ListItem key={consent.dcoId} disableGutters>
                  <ListItemText
                    primary={`${fDateOnly(consent.acceptedAt)} · ${methodLabel(consent.method)} · política ${consent.policyVersion}`}
                    secondary={
                      consent.revokedAt
                        ? `Revocada el ${fDateTime(consent.revokedAt)} por ${consent.revokedByName ?? '—'}: ${consent.revokedReason}`
                        : `Registrada por ${consent.createdByName ?? '—'}`
                    }
                  />
                </ListItem>
              ))}
            </List>
          </SubCard>

          <SubCard title={`Mascotas (${owner.pets.length})`}>
            {owner.pets.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Todavía no tiene mascotas registradas.
              </Typography>
            ) : (
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {owner.pets.map((pet) => (
                  <Chip
                    key={pet.petId}
                    label={`${pet.name} · historia ${pet.recordNumber}${pet.deceasedAt ? ' · fallecida' : ''}`}
                    variant="outlined"
                  />
                ))}
              </Stack>
            )}
          </SubCard>
        </Stack>
      )}
    </BaseDialog>
  );
});

export default OwnerDetailDialog;
