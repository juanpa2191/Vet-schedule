// Formulario de vacunación (ADR-0011), móvil primero (DEC-040). Tres modos:
//   create  → nueva vacunación de una mascota; quien registra nombra al veterinario responsable
//             (el auxiliar la deja abierta y el veterinario la cierra; DOM-09)
//   edit    → vacunación abierta del responsable
//   correct → vacunación cerrada: pide el motivo de la corrección (DOM-02)
// Al elegir la vacuna del catálogo, el servidor sugiere la próxima dosis; el veterinario la puede cambiar.
// "Guardar y cerrar" solo aparece cuando quien registra es el responsable.
import PropTypes from 'prop-types';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Button, Grid, Stack, Typography } from '@mui/material';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { vaccinesApi } from 'api/requests/vaccinesApi';
import { closeVaccinationAPI, correctVaccinationAPI, previewNextDoseAPI, saveVaccinationAPI } from 'api/requests/vaccinationsApi';
import useAuth from 'hooks/useAuth';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateField from 'ui-component/forms/DateField';
import FormSection from 'ui-component/forms/FormSection';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { fDateOnly } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REASON_MAX, REASON_MIN } from 'views/clinical/clinicalRecords/clinicalRecordTerms';
import { EMPTY_VACCINATION, formToVaccination, vaccinationToForm } from '../vaccinationTerms';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const MODE_OPTIONS = [
  { value: 'catalog', label: 'Del catálogo' },
  { value: 'other', label: 'Otra (escribir)' }
];
const OTHER_FIELDS = [
  { name: 'vaccineOther', label: 'Nombre de la vacuna', rules: { required: 'Escribe el nombre de la vacuna.', ...max(80) } }
];
const LOT_FIELDS = [
  { name: 'laboratory', label: 'Laboratorio', rules: max(80), grid: HALF },
  { name: 'lot', label: 'Lote', rules: max(40), grid: HALF }
];
const NOTES_FIELDS = [{ name: 'notes', label: 'Observaciones', type: 'textarea', rules: max(1000) }];
const CORRECTION_FIELDS = [
  {
    name: 'correctionReason',
    label: 'Motivo de la corrección',
    type: 'textarea',
    rules: {
      required: 'Falta el motivo de la corrección.',
      minLength: { value: REASON_MIN, message: `Mínimo ${REASON_MIN} caracteres.` },
      maxLength: { value: REASON_MAX, message: `Máximo ${REASON_MAX} caracteres.` }
    }
  }
];
const TITLES = { create: 'Registrar vacuna', edit: 'Editar vacunación', correct: 'Corregir vacunación' };

// open({ mode: 'create', petId, speciesId }) · open({ mode: 'edit' | 'correct', clrId, vaccination, speciesId }).
const VaccinationDialog = forwardRef(function VaccinationDialog({ onSaved }, ref) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [vaccines, setVaccines] = useState([]);
  const [vets, setVets] = useState([]);
  const [suggestion, setSuggestion] = useState(null);
  const keys = useRef({ save: null, close: null });
  const methods = useForm({ defaultValues: { ...EMPTY_VACCINATION, vetId: null, correctionReason: '' } });
  const [vaccineMode, vaccineId, vetId] = useWatch({ control: methods.control, name: ['vaccineMode', 'vaccineId', 'vetId'] });

  useImperativeHandle(ref, () => ({
    async open(next) {
      keys.current = { save: next.mode === 'edit' ? null : newIdempotencyKey(), close: newIdempotencyKey() };
      setTarget(next);
      setSuggestion(null);
      const current = next.vaccination?.vaccineId;
      methods.reset({ ...(next.vaccination ? vaccinationToForm(next.vaccination) : EMPTY_VACCINATION), vetId: null, correctionReason: '' });
      setOpen(true);
      try {
        const [vaccineList, vetList] = await Promise.all([
          vaccinesApi.select({ ...(next.speciesId ? { speId: next.speciesId } : {}), ...(current ? { includeId: current } : {}) }),
          next.mode === 'create' ? getVetsSelectAPI() : Promise.resolve({ data: [] })
        ]);
        setVaccines(vaccineList.data);
        setVets(vetList.data);
        // Si quien registra es veterinario, queda como responsable; el auxiliar elige.
        if (next.mode === 'create' && vetList.data.some((vet) => vet.value === user?.useId)) methods.setValue('vetId', user.useId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudieron cargar las vacunas.'));
      }
    }
  }));

  // La sugerencia de próxima dosis llega del servidor al elegir la vacuna (ADR-0011, decisión 3).
  useEffect(() => {
    if (!open || target?.mode !== 'create' || vaccineMode !== 'catalog' || !vaccineId) {
      setSuggestion(null);
      return undefined;
    }
    let active = true;
    previewNextDoseAPI(vaccineId)
      .then(({ data }) => {
        if (!active) return;
        setSuggestion(data.nextDoseDate);
        if (data.nextDoseDate) methods.setValue('nextDoseDate', data.nextDoseDate, { shouldDirty: true });
      })
      .catch(() => active && setSuggestion(null));
    return () => {
      active = false;
    };
  }, [open, target?.mode, vaccineMode, vaccineId, methods]);

  const submit = (andClose) =>
    methods.handleSubmit(async ({ correctionReason, vetId: chosenVet, ...values }) => {
      setBusy(true);
      try {
        let clrId = target.clrId;
        const content = formToVaccination(values);
        if (target.mode === 'correct') {
          const { data } = await correctVaccinationAPI({ clrId, correctionReason: correctionReason.trim(), ...content }, keys.current.save);
          showSuccess(data.message);
        } else {
          const { data } = await saveVaccinationAPI(
            target.mode === 'create' ? { petId: target.petId, vetId: chosenVet, ...content } : { clrId, ...content },
            keys.current.save
          );
          clrId = data.clrId ?? clrId;
          // Ya creada: si el cierre falla, el siguiente intento edita esta misma vacunación.
          setTarget((current) => ({ ...current, mode: 'edit', clrId }));
          keys.current.save = null;
          if (andClose) {
            const closed = await closeVaccinationAPI(clrId, keys.current.close);
            showSuccess(closed.data.message);
          } else {
            showSuccess(data.message);
          }
        }
        setOpen(false);
        onSaved(clrId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo guardar la vacunación.'));
      } finally {
        setBusy(false);
      }
    })();

  const mode = target?.mode;
  const correcting = mode === 'correct';
  const saving = busy || methods.formState.isSubmitting;
  // Guardar y cerrar: solo el responsable firma. En edición, quien edita ya es el responsable.
  const canCloseNow = mode === 'edit' || (mode === 'create' && vetId === user?.useId);

  return (
    <BaseDialog
      open={open}
      title={TITLES[mode] ?? 'Vacunación'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
      saving={saving}
      submitText={correcting ? 'Guardar corrección' : 'Guardar'}
      maxWidth="sm"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          {correcting && (
            <FormSection title="Corrección">
              <Grid size={{ xs: 12 }}>
                <Typography variant="body2" color="text.secondary">
                  La vacunación está cerrada: el cambio queda en la historia con este motivo.
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <GenericFormSection fields={CORRECTION_FIELDS} />
              </Grid>
            </FormSection>
          )}
          {mode === 'create' && (
            <FormSection title="Responsable">
              <Grid size={{ xs: 12 }}>
                <SearchSelect
                  name="vetId"
                  label="Veterinario responsable"
                  options={vets}
                  rules={{ required: 'Elige el veterinario responsable.' }}
                  helperText="Quien firma la vacunación al cerrarla."
                />
              </Grid>
            </FormSection>
          )}
          <FormSection title="Vacuna">
            <Grid size={{ xs: 12 }}>
              <RadioGroupField name="vaccineMode" label="Vacuna" options={MODE_OPTIONS} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              {vaccineMode === 'catalog' ? (
                <SearchSelect
                  name="vaccineId"
                  label="Vacuna del catálogo"
                  options={vaccines}
                  rules={{ required: 'Elige la vacuna.' }}
                  noOptionsText="No hay vacunas para esta especie"
                />
              ) : (
                <GenericFormSection fields={OTHER_FIELDS} />
              )}
            </Grid>
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={LOT_FIELDS} />
            </Grid>
            <Grid size={HALF}>
              <DateField name="lotExpiry" label="Vencimiento del lote" helperText="Opcional." />
            </Grid>
            <Grid size={HALF}>
              <DateField
                name="nextDoseDate"
                label="Próxima dosis"
                helperText={suggestion ? `Sugerida: ${fDateOnly(suggestion)}. Puedes cambiarla.` : 'Opcional. Posterior a la aplicación.'}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={NOTES_FIELDS} />
            </Grid>
          </FormSection>
          {canCloseNow && (
            <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
              <Button variant="outlined" onClick={() => submit(true)} disabled={saving}>
                Guardar y cerrar
              </Button>
            </Stack>
          )}
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

VaccinationDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default VaccinationDialog;
