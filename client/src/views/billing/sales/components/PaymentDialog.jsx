// Cobrar una venta (ADR-0017, decisión 5): uno o varios pagos que cubren el total; el cambio sale del
// efectivo. Necesita el turno de caja abierto de quien cobra. Clave de idempotencia nueva al abrir: un
// doble clic no cobra dos veces.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Alert, Stack, Typography } from '@mui/material';
import { confirmSaleAPI } from 'api/requests/salesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import EditableList from 'ui-component/forms/EditableList';
import MoneyField from 'ui-component/forms/MoneyField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { fMoneyText } from 'utils/formatNumber';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { differencePreview, PAYMENT_METHOD_OPTIONS, sumPreview } from '../../billingTerms';

const EMPTY_PAYMENT = () => ({ method: 'CASH', amount: '', reference: '' });

function Balance({ total }) {
  const payments = useWatch({ name: 'payments' }) ?? [];
  const paid = sumPreview(payments.map((payment) => payment.amount));
  const balance = differencePreview(paid, total);
  const missing = balance.startsWith('-');
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-end' }}>
      <Typography variant="h5">Total: {fMoneyText(total)}</Typography>
      <Typography variant="body2" color={missing ? 'error.main' : 'success.main'}>
        {missing ? `Falta ${fMoneyText(balance.slice(1))}` : `Cambio: ${fMoneyText(balance)}`}
      </Typography>
    </Stack>
  );
}
Balance.propTypes = { total: PropTypes.string.isRequired };

const PaymentDialog = forwardRef(function PaymentDialog({ onPaid }, ref) {
  const [sale, setSale] = useState(null);
  const key = useRef(null);
  const methods = useForm({ defaultValues: { payments: [EMPTY_PAYMENT()] } });

  useImperativeHandle(ref, () => ({
    open(target) {
      key.current = newIdempotencyKey();
      methods.reset({ payments: [{ ...EMPTY_PAYMENT(), amount: target.total }] });
      setSale(target);
    }
  }));

  const columns = useMemo(
    () => [
      { name: 'method', label: 'Medio', width: '1fr', render: ({ name, label }) => <SearchSelect name={name} label={label} options={PAYMENT_METHOD_OPTIONS} rules={{ required: 'Elige el medio.' }} /> },
      { name: 'amount', label: 'Valor', width: '1fr', render: ({ name, label }) => <MoneyField name={name} label={label} rules={{ required: 'Falta el valor.' }} /> },
      { name: 'reference', label: 'Referencia (opcional)', width: '1fr', render: ({ name, label }) => <TextInput name={name} label={label} maxLength={60} /> }
    ],
    []
  );

  const onSubmit = methods.handleSubmit(async ({ payments }) => {
    try {
      const { data } = await confirmSaleAPI(
        { salId: sale.salId, payments: payments.map((p) => ({ method: p.method, amount: p.amount, reference: p.reference?.trim() || null })) },
        key.current
      );
      const change = data.change && data.change !== '0.00' ? ` Cambio: ${fMoneyText(data.change)}.` : '';
      showSuccess(`Venta cobrada: ${data.number}.${change}`);
      setSale(null);
      onPaid(sale.salId);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cobrar la venta.'));
    }
  });

  return (
    <BaseDialog
      open={Boolean(sale)}
      title="Cobrar venta"
      onClose={() => setSale(null)}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      submitText="Cobrar"
      maxWidth="md"
      fullScreenOnMobile
    >
      {sale && (
        <FormProvider {...methods}>
          <Stack spacing={2}>
            <Alert severity="info">Puedes combinar medios. Lo que no es efectivo no supera el total; el cambio sale del efectivo.</Alert>
            <EditableList name="payments" title="Pagos" rowLabel="Pago" addLabel="Agregar pago" columns={columns} newRow={EMPTY_PAYMENT} min={1} minMessage="Registra al menos un pago." max={10} />
            <Balance total={sale.total} />
          </Stack>
        </FormProvider>
      )}
    </BaseDialog>
  );
});

PaymentDialog.propTypes = { onPaid: PropTypes.func.isRequired };

export default PaymentDialog;
