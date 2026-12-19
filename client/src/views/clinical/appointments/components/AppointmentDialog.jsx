// Agendar o editar una cita (ADR-0013), móvil primero (DEC-040): mascota, veterinario, tipo, inicio,
// duración (30 minutos por defecto), motivo y comentarios. Cambiar la hora o el veterinario de una cita
// confirmada la reprograma (vuelve a agendada). Los cruces de horario los rechaza el servidor con la
// cita que choca.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { saveAppointmentAPI } from 'api/requests/appointmentsApi';
import useAuth from 'hooks/useAuth';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateTimeField from 'ui-component/forms/DateTimeField';
import FormSection from 'ui-component/forms/FormSection';
import NumberField from 'ui-component/forms/NumberField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { DEFAULT_MINUTES, endFrom, minutesBetween, searchPets, TYPE_OPTIONS } from '../appointmentTerms';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const TEXT_FIELDS = [
  { name: 'reason', label: 'Motivo', rules: max(300) },
  { name: 'comments', label: 'Comentarios', type: 'textarea', rules: max(1000) }
];
const EMPTY = { petId: null, vetId: null, type: 'CONSULTATION', start: null, minutes: DEFAULT_MINUTES, reason: '', comments: '' };

// open({ start?, petId?, petLabel?, vetId? }) para agendar · open({ appointment }) para editar.
const AppointmentDialog = forwardRef(function AppointmentDialog({ onSaved }, ref) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [fixedPet, setFixedPet] = useState(null);
  const [vets, setVets] = useState([]);
  const key = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });

  useImperativeHandle(ref, () => ({
    async open(next = {}) {
      const apt = next.appointment ?? null;
      key.current = apt ? null : newIdempotencyKey();
      setEditing(apt);
      let pet = null;
      if (apt) pet = { value: apt.petId, label: apt.petName };
      else if (next.petId) pet = { value: next.petId, label: next.petLabel };
      setFixedPet(pet);
      methods.reset(
        apt
          ? {
              petId: apt.petId,
              vetId: apt.vetId,
              type: apt.type,
              start: apt.start,
              minutes: minutesBetween(apt.start, apt.end),
              reason: apt.reason ?? '',
              comments: apt.comments ?? ''
            }
          : { ...EMPTY, petId: next.petId ?? null, vetId: next.vetId ?? null, start: next.start ?? null }
      );
      setOpen(true);
      try {
        const { data } = await getVetsSelectAPI();
        setVets(data);
        // Si quien agenda es veterinario y no se eligió otro, la cita queda con él.
        if (!apt && !next.vetId && data.some((vet) => vet.value === user?.useId)) methods.setValue('vetId', user.useId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar la lista de veterinarios.'));
      }
    }
  }));

  const submit = methods.handleSubmit(async ({ petId, vetId, type, start, minutes, reason, comments }) => {
    try {
      const params = { vetId, type, start, end: endFrom(start, minutes), reason, comments };
      const { data } = await saveAppointmentAPI(editing ? { aptId: editing.aptId, ...params } : { petId, ...params }, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved(data.aptId ?? editing?.aptId);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la cita.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={editing ? 'Editar cita' : 'Agendar cita'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      saving={methods.formState.isSubmitting}
      submitText="Guardar"
      maxWidth="sm"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <FormSection title="Paciente y veterinario">
            <Grid size={{ xs: 12 }}>
              {fixedPet ? (
                <SearchSelect name="petId" label="Mascota" options={[fixedPet]} disabled />
              ) : (
                <SearchSelect
                  name="petId"
                  label="Mascota"
                  loadOptions={searchPets}
                  rules={{ required: 'Elige la mascota.' }}
                  placeholder="Nombre, historia o propietario"
                />
              )}
            </Grid>
            <Grid size={{ xs: 12 }}>
              <SearchSelect name="vetId" label="Veterinario" options={vets} rules={{ required: 'Elige el veterinario.' }} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <RadioGroupField name="type" label="Tipo de cita" options={TYPE_OPTIONS} />
            </Grid>
          </FormSection>
          <FormSection title="Horario">
            <Grid size={HALF}>
              <DateTimeField name="start" label="Inicio" rules={{ required: 'Elige el día y la hora.' }} disablePast={!editing} />
            </Grid>
            <Grid size={HALF}>
              <NumberField
                name="minutes"
                label="Duración"
                min={5}
                max={480}
                helperText="Minutos (5 a 480)"
                rules={{ required: 'Falta la duración.' }}
              />
            </Grid>
          </FormSection>
          <FormSection title="Detalles">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={TEXT_FIELDS} />
            </Grid>
          </FormSection>
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

AppointmentDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default AppointmentDialog;
