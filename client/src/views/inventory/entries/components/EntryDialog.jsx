// Nueva entrada de compra (ADR-0016, decisión 5): proveedor, factura y una línea por producto con lote,
// vencimiento, cantidad y costo. Un producto que no lleva lotes (producto de venta) entra sin lote ni
// vencimiento. El servidor crea el lote si no existe y valida todo bajo el bloqueo de cada producto.
// Clave de idempotencia nueva al abrir (DEC-016): un doble clic no duplica la entrada.
import PropTypes from 'prop-types';
import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { getProductsSelectAPI } from 'api/requests/productsApi';
import { createEntryAPI } from 'api/requests/stockMovementsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import DateField from 'ui-component/forms/DateField';
import EditableList from 'ui-component/forms/EditableList';
import MoneyField from 'ui-component/forms/MoneyField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { toDateOnly } from 'utils/dateValue';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { quantityRules, quantityText, unitLabel } from '../../inventoryTerms';

const MAX_LINES = 50;
const HALF = { xs: 12, sm: 6 };
const EMPTY_LINE = () => ({ prdId: null, lotNumber: '', expiryDate: null, quantity: '', unitCost: '' });
const emptyEntry = () => ({
  date: toDateOnly(new Date()),
  supplier: '',
  supplierTaxId: '',
  invoiceNumber: '',
  notes: '',
  lines: [EMPTY_LINE()]
});
const orNull = (text) => (text?.trim() ? text.trim() : null);

/** ¿El producto elegido en la fila lleva lote? Sin producto elegido, se asume que sí. */
const useLineProduct = (index, products) => {
  const { control } = useFormContext();
  const prdId = useWatch({ control, name: `lines.${index}.prdId` });
  return prdId ? products.current[prdId] : null;
};

const LotCell = ({ name, label, index, products }) => {
  const product = useLineProduct(index, products);
  const tracks = product?.tracksLots ?? true;
  return (
    <TextInput
      name={name}
      label={label}
      maxLength={40}
      disabled={!tracks}
      helperText={tracks ? undefined : 'No lleva lote'}
      rules={{ validate: (value, form) => !tracks || !form.lines[index].prdId || Boolean(value?.trim()) || 'Falta el lote.' }}
    />
  );
};

const ExpiryCell = ({ name, label, index, products }) => {
  const product = useLineProduct(index, products);
  const tracks = product?.tracksLots ?? true;
  return (
    <DateField
      name={name}
      label={label}
      disabled={!tracks}
      rules={{ validate: { lot: (value, form) => !tracks || !form.lines[index].prdId || Boolean(value) || 'Falta el vencimiento.' } }}
    />
  );
};

const QuantityCell = ({ name, label, index, products }) => {
  const product = useLineProduct(index, products);
  return (
    <TextInput name={name} label={product ? `${label} (${unitLabel(product.unit)})` : label} rules={quantityRules()} inputMode="decimal" />
  );
};

const CELL_PROPS = {
  name: PropTypes.string.isRequired,
  label: PropTypes.string,
  index: PropTypes.number.isRequired,
  products: PropTypes.object.isRequired
};
LotCell.propTypes = CELL_PROPS;
ExpiryCell.propTypes = CELL_PROPS;
QuantityCell.propTypes = CELL_PROPS;

const EntryDialog = forwardRef(function EntryDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const key = useRef(null);
  // Opciones de producto ya vistas (por id): de ahí sale si la fila lleva lote y su unidad.
  const products = useRef({});
  const methods = useForm({ defaultValues: emptyEntry() });

  useImperativeHandle(ref, () => ({
    open() {
      key.current = newIdempotencyKey();
      methods.reset(emptyEntry());
      setOpen(true);
    }
  }));

  const loadProducts = useCallback(async (search) => {
    const { data } = await getProductsSelectAPI(search);
    data.forEach((option) => {
      products.current[option.value] = option;
    });
    return data;
  }, []);

  const columns = useMemo(
    () => [
      {
        name: 'prdId',
        label: 'Producto',
        width: '2fr',
        render: ({ name, label }) => (
          <SearchSelect
            name={name}
            label={label}
            loadOptions={loadProducts}
            rules={{ required: 'Elige el producto.' }}
            noOptionsText="No hay productos activos"
          />
        )
      },
      { name: 'lotNumber', label: 'Lote', render: (props) => <LotCell {...props} products={products} /> },
      { name: 'expiryDate', label: 'Vencimiento', render: (props) => <ExpiryCell {...props} products={products} /> },
      { name: 'quantity', label: 'Cantidad', width: '0.8fr', render: (props) => <QuantityCell {...props} products={products} /> },
      { name: 'unitCost', label: 'Costo unitario', width: '0.9fr', render: ({ name, label }) => <MoneyField name={name} label={label} /> }
    ],
    [loadProducts]
  );

  const onSubmit = methods.handleSubmit(async (values) => {
    const body = {
      date: values.date,
      supplier: values.supplier.trim(),
      supplierTaxId: orNull(values.supplierTaxId),
      invoiceNumber: orNull(values.invoiceNumber),
      notes: orNull(values.notes),
      lines: values.lines.map((line) => {
        const tracks = products.current[line.prdId]?.tracksLots ?? true;
        return {
          prdId: line.prdId,
          lotNumber: tracks ? orNull(line.lotNumber) : null,
          expiryDate: tracks ? line.expiryDate : null,
          quantity: quantityText(line.quantity),
          unitCost: line.unitCost || null
        };
      })
    };
    try {
      const { data } = await createEntryAPI(body, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo registrar la entrada.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Nueva entrada"
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      saving={methods.formState.isSubmitting}
      submitText="Registrar entrada"
      maxWidth="lg"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <DateField name="date" label="Fecha de la entrada" disableFuture rules={{ required: 'Falta la fecha.' }} />
            </Grid>
            <Grid size={HALF}>
              <TextInput name="supplier" label="Proveedor" maxLength={150} rules={{ required: 'Falta el proveedor.' }} />
            </Grid>
            <Grid size={HALF}>
              <TextInput name="supplierTaxId" label="NIT del proveedor (opcional)" maxLength={20} />
            </Grid>
            <Grid size={HALF}>
              <TextInput name="invoiceNumber" label="Número de factura (opcional)" maxLength={40} />
            </Grid>
          </Grid>
          <EditableList
            name="lines"
            title="Productos"
            rowLabel="Producto"
            addLabel="Agregar producto"
            columns={columns}
            newRow={EMPTY_LINE}
            min={1}
            minMessage="Agrega al menos un producto."
            max={MAX_LINES}
          />
          <TextInput name="notes" label="Observaciones (opcional)" type="textarea" maxLength={500} />
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

EntryDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default EntryDialog;
