// Formulario de consulta (ADR-0010) por secciones, móvil primero (DEC-040): motivo y anamnesis,
// signos vitales, examen por sistemas, diagnóstico y planes. Tres modos:
//   create  → nueva consulta de una mascota (clave de idempotencia al abrir, DEC-016)
//   edit    → consulta abierta del responsable (sin motivo)
//   correct → consulta cerrada: pide el motivo de la corrección (DOM-02)
// "Guardar y cerrar" guarda y firma en seguida; el cierre lo valida el servidor (DOM-09).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Box, Button, Grid, Stack, Typography } from '@mui/material';
import { closeConsultationAPI, correctConsultationAPI, saveConsultationAPI } from 'api/requests/consultationsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateField from 'ui-component/forms/DateField';
import FormSection from 'ui-component/forms/FormSection';
import MeasureField from 'ui-component/forms/MeasureField';
import NumberField from 'ui-component/forms/NumberField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REASON_MAX, REASON_MIN } from 'views/clinical/clinicalRecords/clinicalRecordTerms';
import { consultationToForm, EMPTY_CONSULTATION, EXAM_STATUS_OPTIONS, EXAM_SYSTEM_LABELS } from '../consultationTerms';

const HALF = { xs: 12, sm: 6 };
const THIRD = { xs: 6, sm: 4 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const REASON_FIELDS = [
  { name: 'reason', label: 'Motivo de consulta', rules: max(500) },
  { name: 'anamnesis', label: 'Anamnesis', type: 'textarea', rules: max(5000) }
];
const MUCOUS_FIELDS = [{ name: 'mucousMembranes', label: 'Mucosas', rules: max(100) }];
const DIAGNOSIS_FIELDS = [
  { name: 'presumptiveDiagnosis', label: 'Diagnóstico presuntivo', type: 'textarea', rules: max(5000) },
  { name: 'finalDiagnosis', label: 'Diagnóstico final', type: 'textarea', rules: max(5000) },
  { name: 'diagnosticPlan', label: 'Plan diagnóstico', type: 'textarea', rules: max(5000) },
  { name: 'therapeuticPlan', label: 'Plan terapéutico', type: 'textarea', rules: max(5000) }
];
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
const TITLES = { create: 'Nueva consulta', edit: 'Editar consulta', correct: 'Corregir consulta' };

// open({ mode: 'create', petId }) · open({ mode: 'edit' | 'correct', clrId, consultation }); onSaved(clrId) después de guardar.
const ConsultationDialog = forwardRef(function ConsultationDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const keys = useRef({ save: null, close: null });
  const methods = useForm({ defaultValues: { ...EMPTY_CONSULTATION, correctionReason: '' } });

  useImperativeHandle(ref, () => ({
    open(next) {
      keys.current = { save: next.mode === 'edit' ? null : newIdempotencyKey(), close: newIdempotencyKey() };
      setTarget(next);
      methods.reset({ ...(next.consultation ? consultationToForm(next.consultation) : EMPTY_CONSULTATION), correctionReason: '' });
      setOpen(true);
    }
  }));

  const submit = (andClose) =>
    methods.handleSubmit(async ({ correctionReason, ...values }) => {
      setBusy(true);
      try {
        let clrId = target.clrId;
        if (target.mode === 'correct') {
          const { data } = await correctConsultationAPI({ clrId, correctionReason: correctionReason.trim(), ...values }, keys.current.save);
          showSuccess(data.message);
        } else {
          const { data } = await saveConsultationAPI(
            target.mode === 'create' ? { petId: target.petId, ...values } : { clrId, ...values },
            keys.current.save
          );
          clrId = data.clrId ?? clrId;
          // Ya creada: si el cierre falla, el siguiente intento edita esta misma consulta.
          setTarget((current) => ({ ...current, mode: 'edit', clrId }));
          keys.current.save = null;
          if (andClose) {
            const closed = await closeConsultationAPI(clrId, keys.current.close);
            showSuccess(closed.data.message);
          } else {
            showSuccess(data.message);
          }
        }
        setOpen(false);
        onSaved(clrId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo guardar la consulta.'));
      } finally {
        setBusy(false);
      }
    })();

  const correcting = target?.mode === 'correct';
  const saving = busy || methods.formState.isSubmitting;

  return (
    <BaseDialog
      open={open}
      title={TITLES[target?.mode] ?? 'Consulta'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
      saving={saving}
      submitText={correcting ? 'Guardar corrección' : 'Guardar'}
      maxWidth="md"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          {correcting && (
            <FormSection title="Corrección">
              <Grid size={{ xs: 12 }}>
                <Typography variant="body2" color="text.secondary">
                  La consulta está cerrada: el cambio queda en la historia con este motivo.
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <GenericFormSection fields={CORRECTION_FIELDS} />
              </Grid>
            </FormSection>
          )}
          <FormSection title="Motivo y anamnesis">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={REASON_FIELDS} />
            </Grid>
          </FormSection>
          <FormSection title="Signos vitales">
            <Grid size={THIRD}>
              <MeasureField name="weightKg" label="Peso" unit="kg" scale={3} />
            </Grid>
            <Grid size={THIRD}>
              <MeasureField name="temperatureC" label="Temperatura" unit="°C" scale={1} />
            </Grid>
            <Grid size={THIRD}>
              <MeasureField name="crtSeconds" label="Llenado capilar" unit="s" scale={1} />
            </Grid>
            <Grid size={THIRD}>
              <NumberField name="heartRate" label="Frec. cardiaca" min={0} helperText="lpm" />
            </Grid>
            <Grid size={THIRD}>
              <NumberField name="respiratoryRate" label="Frec. respiratoria" min={0} helperText="rpm" />
            </Grid>
            <Grid size={THIRD}>
              <NumberField name="bodyCondition" label="Condición corporal" min={1} max={9} helperText="1 a 9" />
            </Grid>
            <Grid size={THIRD}>
              <NumberField name="dehydrationPct" label="Deshidratación" min={0} max={15} helperText="% estimado" />
            </Grid>
            <Grid size={{ xs: 12, sm: 8 }}>
              <GenericFormSection fields={MUCOUS_FIELDS} />
            </Grid>
          </FormSection>
          <FormSection title="Examen por sistemas" grid={false}>
            <Stack spacing={1.5}>
              {Object.entries(EXAM_SYSTEM_LABELS).map(([system, label], index) => (
                <Box key={system}>
                  <RadioGroupField name={`exams.${index}.status`} label={label} options={EXAM_STATUS_OPTIONS} />
                  <GenericFormSection
                    fields={[{ name: `exams.${index}.notes`, label: `Observación de ${label.toLowerCase()}`, rules: max(500) }]}
                  />
                </Box>
              ))}
            </Stack>
          </FormSection>
          <FormSection title="Diagnóstico y planes">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={DIAGNOSIS_FIELDS} />
            </Grid>
            <Grid size={HALF}>
              <DateField name="nextControlDate" label="Próximo control" helperText="Opcional. Posterior a la atención." disablePast />
            </Grid>
          </FormSection>
          {!correcting && (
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

ConsultationDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default ConsultationDialog;
