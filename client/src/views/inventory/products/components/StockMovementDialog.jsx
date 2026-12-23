// Salida (uso en paciente, consumo interno, entrega al propietario) o ajuste y baja de un lote
// (ADR-0016, decisión 7). La lista de lotes viene de la ficha: el que vence primero arriba (FEFO), así
// que queda elegido por defecto. Un lote vencido solo sale por baja. El servidor valida el stock bajo
// el bloqueo del producto. Clave de idempotencia nueva al abrir (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import { createAdjustmentAPI, createExitAPI } from 'api/requests/stockMovementsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { fDateOnly } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import {
  ADJUSTMENT_TYPE_OPTIONS,
  EXIT_TYPE_OPTIONS,
  fQuantity,
  isPositiveQuantity,
  lotName,
  quantityRules,
  quantityText,
  unitLabel
} from '../../inventoryTerms';

const lotOption = (lot, unit) => ({
  value: lot.pltId,
  label: [
    lotName(lot),
    `${fQuantity(lot.stock)} ${unit}`,
    lot.expiryDate ? `vence ${fDateOnly(lot.expiryDate)}` : null,
    lot.expired ? 'vencido' : null
  ]
    .filter(Boolean)
    .join(' · ')
});

// open({ mode: 'exit' | 'adjustment', product })
const StockMovementDialog = forwardRef(function StockMovementDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const key = useRef(null);
  const methods = useForm({ defaultValues: { type: '', pltId: null, quantity: '', reason: '' } });
  const type = useWatch({ control: methods.control, name: 'type' });

  useImperativeHandle(ref, () => ({
    open(next) {
      key.current = newIdempotencyKey();
      setTarget(next);
      const firstUsable = next.product.lots.find((lot) => !lot.expired && isPositiveQuantity(lot.stock)) ?? next.product.lots[0];
      methods.reset({
        type: next.mode === 'exit' ? 'PATIENT_USE' : 'ADJUST_OUT',
        pltId: firstUsable?.pltId ?? null,
        quantity: '',
        reason: ''
      });
      setOpen(true);
    }
  }));

  const adjustment = target?.mode === 'adjustment';
  const unit = target ? unitLabel(target.product.unit) : '';
  const lots = (target?.product.lots ?? []).filter((lot) => adjustment || !lot.expired);

  const onSubmit = methods.handleSubmit(async (values) => {
    const body = {
      prdId: target.product.prdId,
      pltId: values.pltId,
      type: values.type,
      quantity: quantityText(values.quantity),
      reason: values.reason.trim() || null
    };
    try {
      const { data } = await (adjustment ? createAdjustmentAPI(body, key.current) : createExitAPI(body, key.current));
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar el movimiento.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={adjustment ? 'Ajuste o baja' : 'Registrar salida'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      submitText="Registrar"
      maxWidth="sm"
      fullScreenOnMobile
    >
      {target && (
        <FormProvider {...methods}>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              {target.product.name}. Las cantidades van en {unit}.
            </Typography>
            <RadioGroupField
              name="type"
              label="Tipo"
              options={adjustment ? ADJUSTMENT_TYPE_OPTIONS : EXIT_TYPE_OPTIONS}
              rules={{ required: 'Elige el tipo.' }}
            />
            <SearchSelect
              name="pltId"
              label="Lote"
              options={lots.map((lot) => lotOption(lot, unit))}
              rules={{ required: 'Elige el lote.' }}
              helperText={adjustment ? 'Un lote vencido sale por baja.' : 'El que vence primero aparece arriba.'}
              noOptionsText="No hay lotes con existencias"
            />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextInput name="quantity" label={`Cantidad (${unit})`} rules={quantityRules()} inputMode="decimal" />
              </Grid>
            </Grid>
            <TextInput
              name="reason"
              label={adjustment ? 'Motivo' : 'Detalle (opcional)'}
              type="textarea"
              maxLength={300}
              rules={adjustment ? { required: 'Falta el motivo.', minLength: { value: 3, message: 'Mínimo 3 caracteres.' } } : undefined}
              helperText={type === 'WRITE_OFF' ? 'Por ejemplo: vencido, dañado o perdido.' : undefined}
            />
          </Stack>
        </FormProvider>
      )}
    </BaseDialog>
  );
});

StockMovementDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default StockMovementDialog;
