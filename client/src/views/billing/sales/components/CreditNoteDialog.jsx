// Nota crédito de una venta pagada (ADR-0017, decisión 13): la única corrección de una venta. Devuelve
// unidades (devolución o anulación, que pueden volver al inventario) o un valor (descuento o ajuste). El
// servidor no deja acreditar más de lo cobrado por línea. Clave de idempotencia nueva al abrir.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Alert, Grid, Stack, Typography } from '@mui/material';
import { createCreditNoteAPI } from 'api/requests/salesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SubCard from 'ui-component/cards/SubCard';
import CheckboxField from 'ui-component/forms/CheckboxField';
import MoneyField from 'ui-component/forms/MoneyField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { fMoneyText } from 'utils/formatNumber';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { CREDIT_CONCEPT_OPTIONS, differencePreview, PAYMENT_METHOD_OPTIONS, QUANTITY_CONCEPTS, quantityText, REASON_MAX, reasonRules } from '../../billingTerms';

const HALF = { xs: 12, sm: 6 };

function LineRow({ line, index }) {
  const concept = useWatch({ name: 'concept' });
  const selected = useWatch({ name: `lines.${index}.selected` });
  const byQuantity = QUANTITY_CONCEPTS.includes(concept);
  const remainingAmount = differencePreview(line.total, line.creditedAmount);
  const remainingQuantity = differencePreview(line.quantity, line.creditedQuantity);
  const done = remainingAmount === '0.00' || remainingAmount.startsWith('-');
  const units = byQuantity ? ` · ${remainingQuantity} unidades` : '';
  const hint = done ? 'Ya acreditada' : `Queda por acreditar ${fMoneyText(remainingAmount)}${units}`;
  return (
    <Grid container spacing={1} sx={{ alignItems: 'center', py: 0.5 }}>
      <Grid size={{ xs: 12, sm: 5 }}>
        <CheckboxField name={`lines.${index}.selected`} label={line.description} disabled={done} />
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', ml: 4 }}>
          {hint}
        </Typography>
      </Grid>
      {selected && byQuantity && (
        <Grid size={{ xs: 6, sm: 3 }}>
          <TextInput name={`lines.${index}.quantity`} label="Unidades" helperText="Vacío: todas las que quedan" />
        </Grid>
      )}
      {selected && !byQuantity && (
        <Grid size={{ xs: 6, sm: 3 }}>
          <MoneyField name={`lines.${index}.amount`} label="Valor" rules={{ required: 'Falta el valor.' }} />
        </Grid>
      )}
      {selected && byQuantity && line.movesStock && (
        <Grid size={{ xs: 6, sm: 4 }}>
          <CheckboxField name={`lines.${index}.restock`} label="Vuelve al inventario" />
        </Grid>
      )}
    </Grid>
  );
}
LineRow.propTypes = { line: PropTypes.object.isRequired, index: PropTypes.number.isRequired };

const CreditNoteDialog = forwardRef(function CreditNoteDialog({ onSaved }, ref) {
  const [sale, setSale] = useState(null);
  const key = useRef(null);
  const methods = useForm({ defaultValues: { concept: 'RETURN', reason: '', refundMethod: 'CASH', lines: [] } });

  useImperativeHandle(ref, () => ({
    open(target) {
      key.current = newIdempotencyKey();
      methods.reset({
        concept: 'RETURN',
        reason: '',
        refundMethod: 'CASH',
        lines: target.lines.map((line) => ({ slnId: line.slnId, selected: false, quantity: '', amount: '', restock: line.movesStock }))
      });
      setSale(target);
    }
  }));

  const onSubmit = methods.handleSubmit(async ({ concept, reason, refundMethod, lines }) => {
    const chosen = lines.filter((line) => line.selected);
    if (!chosen.length) {
      showError('Elige al menos una línea.');
      return;
    }
    const byQuantity = QUANTITY_CONCEPTS.includes(concept);
    try {
      const { data } = await createCreditNoteAPI(
        {
          salId: sale.salId,
          concept,
          reason: reason.trim(),
          refundMethod,
          lines: chosen.map((line) => ({
            slnId: line.slnId,
            quantity: byQuantity && line.quantity ? quantityText(line.quantity) : null,
            amount: byQuantity ? null : line.amount,
            restock: byQuantity && Boolean(line.restock)
          }))
        },
        key.current
      );
      showSuccess(`Nota crédito ${data.number} registrada.`);
      setSale(null);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar la nota crédito.'));
    }
  });

  return (
    <BaseDialog
      open={Boolean(sale)}
      title={sale ? `Nota crédito de ${sale.number}` : 'Nota crédito'}
      onClose={() => setSale(null)}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      submitText="Registrar nota crédito"
      maxWidth="md"
      fullScreenOnMobile
    >
      {sale && (
        <FormProvider {...methods}>
          <Stack spacing={2}>
            <Grid container spacing={2}>
              <Grid size={HALF}>
                <SearchSelect name="concept" label="Concepto" options={CREDIT_CONCEPT_OPTIONS} rules={{ required: 'Elige el concepto.' }} />
              </Grid>
              <Grid size={HALF}>
                <SearchSelect name="refundMethod" label="Cómo se devuelve el dinero" options={PAYMENT_METHOD_OPTIONS} rules={{ required: 'Elige cómo se devuelve.' }} />
              </Grid>
            </Grid>
            <TextInput name="reason" label="Motivo" maxLength={REASON_MAX} rules={reasonRules()} />
            <Alert severity="info">Devolver en efectivo sale de tu turno de caja abierto.</Alert>
            <SubCard title="Líneas">
              {sale.lines.map((line, index) => (
                <LineRow key={line.slnId} line={line} index={index} />
              ))}
            </SubCard>
          </Stack>
        </FormProvider>
      )}
    </BaseDialog>
  );
});

CreditNoteDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default CreditNoteDialog;
