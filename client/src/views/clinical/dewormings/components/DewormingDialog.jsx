// Formulario de desparasitación (ADR-0021), con la forma del de vacunación, móvil primero (DEC-040):
//   create  → nueva desparasitación de una mascota; quien registra nombra al veterinario responsable
//             (el auxiliar la deja abierta y el veterinario la cierra; DOM-09)
//   edit    → desparasitación abierta del responsable
//   correct → desparasitación cerrada: pide el motivo de la corrección (DOM-02)
// Al registrar, el servidor sugiere la próxima fecha según el tipo; el veterinario la puede cambiar.
// "Guardar y cerrar" solo aparece cuando quien registra es el responsable.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Button, Grid, Stack, Typography } from '@mui/material';
import { getVetsSelectAPI } from 'api/requests/clinicalRecordsApi';
import { closeDewormingAPI, correctDewormingAPI, saveDewormingAPI } from 'api/requests/dewormingsApi';
import useAuth from 'hooks/useAuth';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import FormSection from 'ui-component/forms/FormSection';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REASON_MAX, REASON_MIN } from 'views/clinical/clinicalRecords/clinicalRecordTerms';
import { dewormingToForm, EMPTY_DEWORMING, formToDeworming } from '../dewormingTerms';
import DewormingFields from './DewormingFields';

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
const TITLES = { create: 'Registrar desparasitación', edit: 'Editar desparasitación', correct: 'Corregir desparasitación' };

// open({ mode: 'create', petId }) · open({ mode: 'edit' | 'correct', clrId, attendedAt, deworming }).
const DewormingDialog = forwardRef(function DewormingDialog({ onSaved }, ref) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [vets, setVets] = useState([]);
  const keys = useRef({ save: null, close: null });
  const methods = useForm({ defaultValues: { ...EMPTY_DEWORMING, vetId: null, correctionReason: '' } });
  const vetId = useWatch({ control: methods.control, name: 'vetId' });

  useImperativeHandle(ref, () => ({
    async open(next) {
      keys.current = { save: next.mode === 'edit' ? null : newIdempotencyKey(), close: newIdempotencyKey() };
      setTarget(next);
      methods.reset({ ...(next.deworming ? dewormingToForm(next.deworming) : EMPTY_DEWORMING), vetId: null, correctionReason: '' });
      setOpen(true);
      if (next.mode !== 'create') return;
      try {
        const { data } = await getVetsSelectAPI();
        setVets(data);
        // Si quien registra es veterinario, queda como responsable; el auxiliar elige.
        if (data.some((vet) => vet.value === user?.useId)) methods.setValue('vetId', user.useId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudieron cargar los veterinarios.'));
      }
    }
  }));

  const submit = (andClose) =>
    methods.handleSubmit(async ({ correctionReason, vetId: chosenVet, ...values }) => {
      setBusy(true);
      try {
        let clrId = target.clrId;
        const content = formToDeworming(values);
        if (target.mode === 'correct') {
          const { data } = await correctDewormingAPI({ clrId, correctionReason: correctionReason.trim(), ...content }, keys.current.save);
          showSuccess(data.message);
        } else {
          const { data } = await saveDewormingAPI(target.mode === 'create' ? { petId: target.petId, vetId: chosenVet, ...content } : { clrId, ...content }, keys.current.save);
          clrId = data.clrId ?? clrId;
          // Ya creada: si el cierre falla, el siguiente intento edita esta misma desparasitación.
          setTarget((current) => ({ ...current, mode: 'edit', clrId }));
          keys.current.save = null;
          if (andClose) {
            const closed = await closeDewormingAPI(clrId, keys.current.close);
            showSuccess(closed.data.message);
          } else {
            showSuccess(data.message);
          }
        }
        setOpen(false);
        onSaved(clrId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo guardar la desparasitación.'));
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
      title={TITLES[mode] ?? 'Desparasitación'}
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
                  La desparasitación está cerrada: el cambio queda en la historia con este motivo. Si cambias el lote o la cantidad, se
                  devuelve lo descontado y se descuenta lo nuevo.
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
                  helperText="Quien firma la desparasitación al cerrarla."
                />
              </Grid>
            </FormSection>
          )}
          <FormSection title="Desparasitación">
            <Grid size={{ xs: 12 }}>
              {open && <DewormingFields attendedAt={target?.attendedAt} saved={target?.deworming} suggest={mode === 'create'} />}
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

DewormingDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default DewormingDialog;
