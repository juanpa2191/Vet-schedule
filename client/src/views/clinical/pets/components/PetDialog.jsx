// Alta y edición de mascota (ADR-0008). Especie y raza del catálogo o escritas (DOM-07); la raza del
// catálogo depende de la especie. La edad aproximada la convierte el servidor en fecha estimada.
// Clave de idempotencia nueva al abrir para crear; null al editar (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { getOwnersSelectAPI } from 'api/requests/ownersApi';
import { getPetAPI, savePetAPI } from 'api/requests/petsApi';
import { breedsApi } from 'api/requests/breedsApi';
import { speciesApi } from 'api/requests/speciesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import CheckboxField from 'ui-component/forms/CheckboxField';
import DateField from 'ui-component/forms/DateField';
import FormSection from 'ui-component/forms/FormSection';
import NumberField from 'ui-component/forms/NumberField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { BIRTH_MODE_OPTIONS, petRequest, REPRODUCTIVE_OPTIONS, SEX_OPTIONS } from '../petTerms';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const NAME_FIELDS = [{ name: 'name', label: 'Nombre', rules: { required: 'Falta el nombre.', ...max(80) } }];
const SPECIES_OTHER_FIELDS = [{ name: 'speciesOther', label: 'Especie', rules: { required: 'Escribe la especie.', ...max(80) } }];
const BREED_OTHER_FIELDS = [{ name: 'breedOther', label: 'Raza (opcional)', rules: max(80) }];
const DETAIL_FIELDS = [
  { name: 'color', label: 'Color (opcional)', grid: HALF, rules: max(80) },
  {
    name: 'microchip',
    label: 'Microchip (opcional)',
    grid: HALF,
    rules: { pattern: { value: /^\d{15}$/, message: 'El microchip lleva 15 dígitos.' } }
  },
  { name: 'temperament', label: 'Temperamento (opcional)', type: 'textarea', rules: max(255) },
  { name: 'diet', label: 'Alimentación (opcional)', type: 'textarea', rules: max(255) }
];

const EMPTY = {
  petId: null,
  ownId: null,
  name: '',
  speId: null,
  speciesIsOther: false,
  speciesOther: '',
  breId: null,
  breedIsOther: false,
  breedOther: '',
  sex: 'UNKNOWN',
  reproductiveStatus: 'UNKNOWN',
  birthMode: 'none',
  birthDate: null,
  approxYears: null,
  approxMonths: null,
  color: '',
  microchip: '',
  temperament: '',
  diet: ''
};

const toForm = (data) => ({
  ...EMPTY,
  petId: data.petId,
  ownId: data.ownId,
  name: data.name,
  speId: data.speId,
  speciesIsOther: !data.speId,
  speciesOther: data.speciesOther ?? '',
  breId: data.breId,
  breedIsOther: Boolean(data.breedOther),
  breedOther: data.breedOther ?? '',
  sex: data.sex,
  reproductiveStatus: data.reproductiveStatus,
  // Una fecha estimada se edita como fecha: así no cambia cada vez que se guarda otro dato.
  birthMode: data.birthDate ? 'date' : 'none',
  birthDate: data.birthDate,
  color: data.color ?? '',
  microchip: data.microchip ?? '',
  temperament: data.temperament ?? '',
  diet: data.diet ?? ''
});

const PetDialog = forwardRef(function PetDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [species, setSpecies] = useState([]);
  const [breeds, setBreeds] = useState([]);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const [petId, ownId, speId, breId, speciesIsOther, breedIsOther, birthMode] = methods.watch([
    'petId',
    'ownId',
    'speId',
    'breId',
    'speciesIsOther',
    'breedIsOther',
    'birthMode'
  ]);
  const initialOwner = useRef(null);
  const initialBreed = useRef(null);

  // Propietarios: búsqueda en el servidor; al editar incluye el actual aunque esté inactivo (DEC-018).
  const loadOwners = useCallback((text) => getOwnersSelectAPI(text, initialOwner.current).then(({ data }) => data), []);

  useEffect(() => {
    if (!open || !speId || speciesIsOther) {
      setBreeds([]);
      return undefined;
    }
    let active = true;
    breedsApi
      .select({ speId, ...(initialBreed.current ? { includeId: initialBreed.current } : {}) })
      .then(({ data }) => active && setBreeds(data))
      .catch(() => active && setBreeds([]));
    return () => {
      active = false;
    };
  }, [open, speId, speciesIsOther]);

  // Cambiar de especie deja sin sentido la raza elegida.
  useEffect(() => {
    if (breId && breeds.length && !breeds.some((breed) => breed.value === breId)) methods.setValue('breId', null);
  }, [breId, breeds, methods]);

  const openWith = async (values, currentSpecies) => {
    const { data } = await speciesApi.select(currentSpecies ? { includeId: currentSpecies } : {});
    setSpecies(data);
    methods.reset(values);
  };

  useImperativeHandle(ref, () => ({
    async newItem() {
      idempotencyKey.current = newIdempotencyKey();
      initialOwner.current = null;
      initialBreed.current = null;
      methods.reset(EMPTY);
      setOpen(true);
      setLoading(true);
      try {
        await openWith(EMPTY, null);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudieron cargar las especies.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    },
    async editItem(row) {
      idempotencyKey.current = null;
      methods.reset({ ...EMPTY, petId: row.petId });
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await getPetAPI(row.petId);
        initialOwner.current = data.ownId;
        initialBreed.current = data.breId;
        await openWith(toForm(data), data.speId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar la mascota.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  const onSubmit = methods.handleSubmit(async (values) => {
    try {
      const { data } = await savePetAPI(petRequest(values), idempotencyKey.current);
      showSuccess(data.recordNumber ? `${data.message} Historia número ${data.recordNumber}.` : data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la mascota.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={petId ? 'Editar mascota' : 'Nueva mascota'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      loading={loading}
      saving={methods.formState.isSubmitting}
      maxWidth="md"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <FormSection title="Mascota">
            <Grid size={{ xs: 12 }}>
              <SearchSelect
                key={`owner-${petId ?? 'new'}-${open}`}
                name="ownId"
                label="Propietario"
                loadOptions={loadOwners}
                rules={{ required: 'Elige el propietario.' }}
                helperText={
                  petId && ownId !== initialOwner.current
                    ? 'Cambiar el propietario queda registrado.'
                    : 'Busca por documento, nombre o móvil.'
                }
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={NAME_FIELDS} />
            </Grid>
            <Grid size={HALF}>
              {speciesIsOther ? (
                <GenericFormSection fields={SPECIES_OTHER_FIELDS} />
              ) : (
                <SearchSelect name="speId" label="Especie" options={species} rules={{ required: 'Elige la especie.' }} />
              )}
              <CheckboxField name="speciesIsOther" label="No está en la lista" />
            </Grid>
            <Grid size={HALF}>
              {speciesIsOther || breedIsOther ? (
                <GenericFormSection fields={BREED_OTHER_FIELDS} />
              ) : (
                <SearchSelect
                  name="breId"
                  label="Raza (opcional)"
                  options={breeds}
                  disabled={!speId}
                  helperText={speId ? undefined : 'Primero la especie.'}
                />
              )}
              {!speciesIsOther && <CheckboxField name="breedIsOther" label="Escribir la raza" />}
            </Grid>
            <Grid size={HALF}>
              <SearchSelect name="sex" label="Sexo" options={SEX_OPTIONS} />
            </Grid>
            <Grid size={HALF}>
              <SearchSelect name="reproductiveStatus" label="Estado reproductivo" options={REPRODUCTIVE_OPTIONS} />
            </Grid>
          </FormSection>
          <FormSection title="Nacimiento">
            <Grid size={{ xs: 12 }}>
              <RadioGroupField name="birthMode" label="Fecha de nacimiento" options={BIRTH_MODE_OPTIONS} />
            </Grid>
            {birthMode === 'date' && (
              <Grid size={HALF}>
                <DateField name="birthDate" label="Fecha de nacimiento" rules={{ required: 'Falta la fecha.' }} disableFuture />
              </Grid>
            )}
            {birthMode === 'approx' && (
              <>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <NumberField name="approxYears" label="Años" min={0} max={50} />
                </Grid>
                <Grid size={{ xs: 6, sm: 3 }}>
                  <NumberField name="approxMonths" label="Meses" min={0} max={11} />
                </Grid>
              </>
            )}
          </FormSection>
          <FormSection title="Otros datos">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={DETAIL_FIELDS} />
            </Grid>
          </FormSection>
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

PetDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default PetDialog;
