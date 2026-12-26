// Ligar una conversación (ADR-0023, decisión 4): se busca el propietario entre los de la clínica y se
// elige la mascota entre las suyas (si tiene una sola, queda elegida). Dejar el propietario vacío quita el
// vínculo. El servidor valida que la mascota sea del propietario.
import PropTypes from 'prop-types';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Grid } from '@mui/material';
import { linkConversationAPI } from 'api/requests/conversationsApi';
import { getOwnerAPI, getOwnersSelectAPI } from 'api/requests/ownersApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const LinkDialog = forwardRef(function LinkDialog({ onSaved }, ref) {
  const methods = useForm({ defaultValues: { ownId: null, petId: null } });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pets, setPets] = useState([]);
  const cnvId = useRef(null);
  const initialOwner = useRef(null);
  const ownId = useWatch({ control: methods.control, name: 'ownId' });

  useImperativeHandle(ref, () => ({
    open(conversation) {
      cnvId.current = conversation.cnvId;
      initialOwner.current = conversation.ownId ?? null;
      methods.reset({ ownId: conversation.ownId ?? null, petId: conversation.petId ?? null });
      setPets([]);
      setOpen(true);
    }
  }));

  // Las mascotas vivas del propietario elegido; con una sola, queda elegida.
  useEffect(() => {
    if (!open || !ownId) {
      setPets([]);
      return undefined;
    }
    let active = true;
    getOwnerAPI(ownId)
      .then(({ data }) => {
        if (!active) return;
        const options = data.pets
          .filter((pet) => !pet.deceasedAt)
          .map((pet) => ({ value: pet.petId, label: `${pet.name} · historia ${pet.recordNumber}` }));
        setPets(options);
        const current = methods.getValues('petId');
        if (!options.some((option) => option.value === current)) {
          methods.setValue('petId', options.length === 1 ? options[0].value : null);
        }
      })
      .catch((err) => showError(apiErrorMessage(err, 'No se pudieron cargar las mascotas del propietario.')));
    return () => {
      active = false;
    };
  }, [open, ownId, methods]);

  const loadOwners = useCallback((search) => getOwnersSelectAPI(search, initialOwner.current || undefined).then(({ data }) => data), []);

  const submit = methods.handleSubmit(async (values) => {
    setSaving(true);
    try {
      const { data } = await linkConversationAPI({
        cnvId: cnvId.current,
        ownId: values.ownId || null,
        petId: values.ownId ? values.petId || null : null
      });
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo ligar la conversación.'));
    } finally {
      setSaving(false);
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Ligar a un propietario"
      onClose={() => setOpen(false)}
      onSubmit={submit}
      saving={saving}
      submitText="Guardar"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <SearchSelect
              name="ownId"
              label="Propietario"
              loadOptions={loadOwners}
              noOptionsText="Escribe el nombre, el documento o el móvil"
              helperText="Déjalo vacío para quitar el propietario de la conversación."
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <SearchSelect
              name="petId"
              label="Mascota (opcional)"
              options={pets}
              disabled={!ownId}
              noOptionsText="El propietario no tiene mascotas"
            />
          </Grid>
        </Grid>
      </FormProvider>
    </BaseDialog>
  );
});

LinkDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default LinkDialog;
