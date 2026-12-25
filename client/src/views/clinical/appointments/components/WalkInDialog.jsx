// Llegó sin cita (ADR-0022, decisión 3), móvil primero (DEC-040): mascota, veterinario que la va a ver,
// tipo, motivo y si es urgente. Entra directo a la sala: no reserva un hueco, así que no se valida contra
// el horario ni contra las citas del veterinario.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid } from '@mui/material';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { walkInAppointmentAPI } from 'api/requests/appointmentsApi';
import useAuth from 'hooks/useAuth';
import BaseDialog from 'ui-component/extended/BaseDialog';
import CheckboxField from 'ui-component/forms/CheckboxField';
import FormSection from 'ui-component/forms/FormSection';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { searchPets, TYPE_OPTIONS, WALK_IN_REASON_MAX, WALK_IN_REASON_MIN } from '../appointmentTerms';

const EMPTY = { petId: null, vetId: null, type: 'CONSULTATION', reason: '', urgent: false };
const REASON_RULES = {
  required: 'Escribe el motivo.',
  validate: (value) => String(value ?? '').trim().length >= WALK_IN_REASON_MIN || `Mínimo ${WALK_IN_REASON_MIN} caracteres.`
};

// open(): registra una llegada sin cita; `onSaved` recarga la sala.
const WalkInDialog = forwardRef(function WalkInDialog({ onSaved }, ref) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [vets, setVets] = useState([]);
  const key = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });

  useImperativeHandle(ref, () => ({
    async open() {
      key.current = newIdempotencyKey();
      methods.reset(EMPTY);
      setOpen(true);
      try {
        const { data } = await getVetsSelectAPI();
        setVets(data);
        // Si quien registra es veterinario, la llegada queda con él (se puede cambiar).
        if (data.some((vet) => vet.value === user?.useId)) methods.setValue('vetId', user.useId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar la lista de veterinarios.'));
      }
    }
  }));

  const submit = methods.handleSubmit(async ({ petId, vetId, type, reason, urgent }) => {
    try {
      const { data } = await walkInAppointmentAPI({ petId, vetId, type, reason: reason.trim(), urgent: Boolean(urgent) }, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved(data.aptId);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar la llegada.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Llegó sin cita"
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      saving={methods.formState.isSubmitting}
      submitText="Registrar llegada"
      maxWidth="sm"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <FormSection title="Paciente y veterinario">
          <Grid size={{ xs: 12 }}>
            <SearchSelect
              name="petId"
              label="Mascota"
              loadOptions={searchPets}
              rules={{ required: 'Elige la mascota.' }}
              placeholder="Nombre, historia o propietario"
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <SearchSelect name="vetId" label="Veterinario" options={vets} rules={{ required: 'Elige el veterinario.' }} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <RadioGroupField name="type" label="Tipo de atención" options={TYPE_OPTIONS} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextInput name="reason" label="Motivo" maxLength={WALK_IN_REASON_MAX} rules={REASON_RULES} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CheckboxField name="urgent" label="Urgente (pasa primero en la sala)" />
          </Grid>
        </FormSection>
      </FormProvider>
    </BaseDialog>
  );
});

WalkInDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default WalkInDialog;
