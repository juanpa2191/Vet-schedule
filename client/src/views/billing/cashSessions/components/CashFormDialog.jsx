// Diálogos de la caja (ADR-0017, decisión 7): abrir el turno con su base, registrar un ingreso o egreso
// con motivo y cerrar con el efectivo contado. Clave de idempotencia nueva al abrir cada uno (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import { closeCashSessionAPI, createCashMovementAPI, openCashSessionAPI } from 'api/requests/cashSessionsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import MoneyField from 'ui-component/forms/MoneyField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import TextInput from 'ui-component/forms/TextInput';
import { fMoneyText } from 'utils/formatNumber';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { differencePreview, REASON_MAX, reasonRules } from '../../billingTerms';

const MOVEMENT_OPTIONS = [
  { value: 'IN', label: 'Ingreso' },
  { value: 'OUT', label: 'Egreso' }
];
const MODES = {
  open: { title: 'Abrir turno de caja', submit: 'Abrir turno' },
  movement: { title: 'Ingreso o egreso de caja', submit: 'Registrar' },
  close: { title: 'Cerrar turno de caja', submit: 'Cerrar turno' }
};

function CloseHint({ expected }) {
  const counted = useWatch({ name: 'amount' });
  const diff = counted && expected ? differencePreview(counted, expected) : null;
  return (
    <Alert severity={diff && diff !== '0.00' ? 'warning' : 'info'}>
      Efectivo esperado: {fMoneyText(expected)}
      {diff ? ` · Diferencia: ${fMoneyText(diff)}` : ''}
    </Alert>
  );
}
CloseHint.propTypes = { expected: PropTypes.string };

// open('open') · open('movement', session) · open('close', session, { asManager })
const CashFormDialog = forwardRef(function CashFormDialog({ onSaved }, ref) {
  const [state, setState] = useState({ open: false, mode: 'open', session: null, asManager: false });
  const key = useRef(null);
  const methods = useForm({ defaultValues: { amount: '', type: 'OUT', reason: '' } });

  useImperativeHandle(ref, () => ({
    open(mode, session = null, { asManager = false } = {}) {
      key.current = newIdempotencyKey();
      methods.reset({ amount: '', type: 'OUT', reason: '' });
      setState({ open: true, mode, session, asManager });
    }
  }));

  const close = () => setState((current) => ({ ...current, open: false }));
  const { mode, session, asManager } = state;

  const onSubmit = methods.handleSubmit(async ({ amount, type, reason }) => {
    try {
      let response;
      if (mode === 'open') response = await openCashSessionAPI(amount, key.current);
      else if (mode === 'movement') response = await createCashMovementAPI({ cshId: session.cshId, type, amount, reason: reason.trim() }, key.current);
      else response = await closeCashSessionAPI({ cshId: session.cshId, countedAmount: amount, reason: reason.trim() || null }, key.current);
      showSuccess(response.data.message);
      close();
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar.'));
    }
  });

  return (
    <BaseDialog
      open={state.open}
      title={MODES[mode].title}
      onClose={close}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      submitText={MODES[mode].submit}
      maxWidth="xs"
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          {mode === 'movement' && <RadioGroupField name="type" label="Tipo" options={MOVEMENT_OPTIONS} />}
          {mode === 'close' && <CloseHint expected={session?.expectedCash ?? null} />}
          <MoneyField
            name="amount"
            label={{ open: 'Base (efectivo inicial)', movement: 'Valor', close: 'Efectivo contado' }[mode]}
            rules={{ required: 'Falta el valor.' }}
          />
          {mode === 'movement' && <TextInput name="reason" label="Motivo" maxLength={REASON_MAX} rules={reasonRules()} />}
          {mode === 'close' && asManager && <TextInput name="reason" label="Motivo (si cierras el turno de otra persona)" maxLength={REASON_MAX} />}
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

CashFormDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default CashFormDialog;
