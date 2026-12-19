// Formulario de fórmula médica (ADR-0012), móvil primero (DEC-040): consulta de origen opcional,
// diagnóstico, medicamentos (lista editable) y observaciones. Tres modos:
//   create  → nueva fórmula de una mascota (el número lo asigna el servidor)
//   edit    → fórmula abierta del responsable
//   correct → fórmula cerrada: pide el motivo de la corrección (DOM-02)
// "Guardar y cerrar" guarda y firma en seguida; el cierre exige tarjeta profesional y firma cargada.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Button, Grid, Stack, Typography } from '@mui/material';
import {
  closePrescriptionAPI,
  correctPrescriptionAPI,
  getPrescriptionOriginsAPI,
  savePrescriptionAPI
} from 'api/requests/prescriptionsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import EditableList from 'ui-component/forms/EditableList';
import FormSection from 'ui-component/forms/FormSection';
import NumberField from 'ui-component/forms/NumberField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { fDateTime } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { REASON_MAX, REASON_MIN } from 'views/clinical/clinicalRecords/clinicalRecordTerms';
import { EMPTY_PRESCRIPTION, MAX_ITEMS, newItem, prescriptionToForm } from '../prescriptionTerms';

const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const DIAGNOSIS_FIELDS = [{ name: 'diagnosis', label: 'Diagnóstico', type: 'textarea', rules: max(1000) }];
const NOTES_FIELDS = [{ name: 'notes', label: 'Observaciones e indicaciones generales', type: 'textarea', rules: max(2000) }];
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
const required = (what) => ({ required: `Falta ${what}.` });
const textColumn = (name, label, maxLength, rules) => ({
  name,
  label,
  render: (props) => <TextInput {...props} maxLength={maxLength} rules={rules} />
});
const ITEM_COLUMNS = [
  textColumn('drug', 'Medicamento', 150, required('el medicamento')),
  textColumn('presentation', 'Presentación', 100),
  textColumn('dose', 'Dosis', 100, required('la dosis')),
  textColumn('route', 'Vía', 50),
  textColumn('frequency', 'Frecuencia', 100, required('la frecuencia')),
  textColumn('duration', 'Duración', 100, required('la duración')),
  { name: 'quantity', label: 'Cantidad', width: '0.6fr', render: (props) => <NumberField {...props} min={1} max={9999} /> },
  textColumn('instructions', 'Indicaciones', 500)
];
const TITLES = { create: 'Nueva fórmula', edit: 'Editar fórmula', correct: 'Corregir fórmula' };

// open({ mode: 'create', petId, consultationId? }) · open({ mode: 'edit' | 'correct', clrId, petId, prescription }).
const PrescriptionDialog = forwardRef(function PrescriptionDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [origins, setOrigins] = useState([]);
  const keys = useRef({ save: null, close: null });
  const methods = useForm({ defaultValues: { ...EMPTY_PRESCRIPTION, correctionReason: '' } });

  useImperativeHandle(ref, () => ({
    async open(next) {
      keys.current = { save: next.mode === 'edit' ? null : newIdempotencyKey(), close: newIdempotencyKey() };
      setTarget(next);
      const form = next.prescription
        ? prescriptionToForm(next.prescription)
        : { ...EMPTY_PRESCRIPTION, items: [newItem()], consultationId: next.consultationId ?? null };
      methods.reset({ ...form, correctionReason: '' });
      setOpen(true);
      try {
        const { data } = await getPrescriptionOriginsAPI(next.petId);
        setOrigins(
          data.map((origin) => ({
            value: origin.clrId,
            label: [fDateTime(origin.attendedAt), origin.reason, origin.diagnosis].filter(Boolean).join(' · ')
          }))
        );
      } catch {
        setOrigins([]);
      }
    }
  }));

  const submit = (andClose) =>
    methods.handleSubmit(async ({ correctionReason, ...values }) => {
      setBusy(true);
      try {
        let clrId = target.clrId;
        if (target.mode === 'correct') {
          const { data } = await correctPrescriptionAPI({ clrId, correctionReason: correctionReason.trim(), ...values }, keys.current.save);
          showSuccess(data.message);
        } else {
          const { data } = await savePrescriptionAPI(
            target.mode === 'create' ? { petId: target.petId, ...values } : { clrId, ...values },
            keys.current.save
          );
          clrId = data.clrId ?? clrId;
          // Ya creada: si el cierre falla, el siguiente intento edita esta misma fórmula.
          setTarget((current) => ({ ...current, mode: 'edit', clrId }));
          keys.current.save = null;
          if (andClose) {
            const closed = await closePrescriptionAPI(clrId, keys.current.close);
            showSuccess(closed.data.message);
          } else {
            showSuccess(data.message);
          }
        }
        setOpen(false);
        onSaved(clrId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo guardar la fórmula.'));
      } finally {
        setBusy(false);
      }
    })();

  const correcting = target?.mode === 'correct';
  const saving = busy || methods.formState.isSubmitting;

  return (
    <BaseDialog
      open={open}
      title={TITLES[target?.mode] ?? 'Fórmula médica'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
      saving={saving}
      submitText={correcting ? 'Guardar corrección' : 'Guardar'}
      maxWidth="lg"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          {correcting && (
            <FormSection title="Corrección">
              <Grid size={{ xs: 12 }}>
                <Typography variant="body2" color="text.secondary">
                  La fórmula está cerrada: el cambio queda en la historia con este motivo, y el PDF dice que se corrigió.
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <GenericFormSection fields={CORRECTION_FIELDS} />
              </Grid>
            </FormSection>
          )}
          <FormSection title="Origen y diagnóstico">
            <Grid size={{ xs: 12 }}>
              <SearchSelect
                name="consultationId"
                label="Consulta de origen"
                options={origins}
                helperText="Opcional. Una renovación puede ir sin consulta."
                noOptionsText="La mascota no tiene consultas"
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={DIAGNOSIS_FIELDS} />
            </Grid>
          </FormSection>
          <EditableList
            name="items"
            title="Medicamentos"
            columns={ITEM_COLUMNS}
            newRow={newItem}
            addLabel="Agregar medicamento"
            rowLabel="Medicamento"
            max={MAX_ITEMS}
            emptyText="Agrega al menos un medicamento para poder cerrar la fórmula."
          />
          <FormSection title="Observaciones">
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={NOTES_FIELDS} />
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

PrescriptionDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default PrescriptionDialog;
