// Agendar o editar una cita (ADR-0013), móvil primero (DEC-040): mascota, veterinario, tipo, inicio,
// duración (30 minutos por defecto), motivo y comentarios. Cambiar la hora o el veterinario de una cita
// confirmada la reprograma (vuelve a agendada). Los cruces y lo que cae fuera del horario de atención
// (ADR-0019) los rechaza el servidor; el diálogo sugiere las horas libres del veterinario ese día. Una
// urgencia se agenda fuera de horario solo con el permiso y queda marcada.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { saveAppointmentAPI } from 'api/requests/appointmentsApi';
import useAuth from 'hooks/useAuth';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import CheckboxField from 'ui-component/forms/CheckboxField';
import DateTimeField from 'ui-component/forms/DateTimeField';
import FormSection from 'ui-component/forms/FormSection';
import NumberField from 'ui-component/forms/NumberField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { parseDateTime, toDateOnly } from 'utils/dateValue';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { DEFAULT_MINUTES, endFrom, minutesBetween, OUTSIDE_HOURS_LABEL, searchPets, TYPE_OPTIONS } from '../appointmentTerms';
import FreeSlots from './FreeSlots';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const TEXT_FIELDS = [
  { name: 'reason', label: 'Motivo', rules: max(300) },
  { name: 'comments', label: 'Comentarios', type: 'textarea', rules: max(1000) }
];
const EMPTY = { petId: null, vetId: null, type: 'CONSULTATION', start: null, minutes: DEFAULT_MINUTES, reason: '', comments: '', outsideHours: false };
const today = () => toDateOnly(new Date());

// open({ start?, petId?, petLabel?, vetId? }) para agendar · open({ appointment }) para editar.
const AppointmentDialog = forwardRef(function AppointmentDialog({ onSaved }, ref) {
  const { user } = useAuth();
  const canDo = useCanDo();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [fixedPet, setFixedPet] = useState(null);
  const [vets, setVets] = useState([]);
  const key = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const [vetId, start, minutes] = useWatch({ control: methods.control, name: ['vetId', 'start', 'minutes'] });
  const slotDate = toDateOnly(parseDateTime(start)) ?? today();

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
              comments: apt.comments ?? '',
              outsideHours: Boolean(apt.outsideHours)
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

  const submit = methods.handleSubmit(async ({ petId, vetId: vet, type, start: from, minutes: length, reason, comments, outsideHours }) => {
    try {
      const params = { vetId: vet, type, start: from, end: endFrom(from, length), reason, comments, ...(outsideHours && canDo('clinical.appointments.outsideHours') ? { outsideHours: true } : {}) };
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
            <Grid size={{ xs: 12 }}>
              <FreeSlots
                vetId={vetId}
                date={slotDate}
                minutes={Number(minutes)}
                selected={start}
                onPick={(value) => methods.setValue('start', value, { shouldDirty: true, shouldValidate: true })}
              />
            </Grid>
            {canDo('clinical.appointments.outsideHours') && (
              <Grid size={{ xs: 12 }}>
                <CheckboxField
                  name="outsideHours"
                  label={OUTSIDE_HOURS_LABEL}
                  helperText="Solo para urgencias: deja agendar fuera del horario y la cita queda marcada."
                />
              </Grid>
            )}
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
