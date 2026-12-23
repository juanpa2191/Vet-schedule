// Alta y edición de producto (ADR-0016, decisiones 2 y 3). Si maneja lotes se decide al crearlo (por
// defecto según el tipo: los de venta no) y no se cambia después. La vacuna del catálogo solo se liga
// a un producto de tipo vacuna. Clave de idempotencia nueva al abrir para crear (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import { getProductAPI, saveProductAPI } from 'api/requests/productsApi';
import { vaccinesApi } from 'api/requests/vaccinesApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import FormSection from 'ui-component/forms/FormSection';
import MoneyField from 'ui-component/forms/MoneyField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { VAT_OPTIONS } from 'views/billing/billingTerms';
import SwitchField from 'ui-component/forms/SwitchField';
import TextInput from 'ui-component/forms/TextInput';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { PRODUCT_TYPE_OPTIONS, quantityText, UNIT_OPTIONS } from '../../inventoryTerms';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const TEXT_FIELDS = [
  { name: 'name', label: 'Nombre', rules: { required: 'Falta el nombre.', ...max(120) } },
  { name: 'presentation', label: 'Presentación o concentración (opcional)', grid: HALF, rules: max(80) },
  { name: 'brand', label: 'Laboratorio o marca (opcional)', grid: HALF, rules: max(80) },
  { name: 'code', label: 'Código interno o de barras (opcional)', grid: HALF, rules: max(40) }
];
const MIN_STOCK = /^\d{0,10}([.,]\d{1,2})?$/;

const EMPTY = {
  prdId: null,
  name: '',
  type: 'MEDICATION',
  unit: 'UNIT',
  presentation: '',
  brand: '',
  code: '',
  tracksLots: true,
  minStock: '',
  // DecimalField guarda null para lo inválido: vacío es ''.
  salePrice: '',
  vat: 'IVA_19',
  vaccineId: null
};

const toForm = (data) => ({
  ...EMPTY,
  prdId: data.prdId,
  name: data.name,
  type: data.type,
  unit: data.unit,
  presentation: data.presentation ?? '',
  brand: data.brand ?? '',
  code: data.code ?? '',
  tracksLots: data.tracksLots,
  minStock: data.minStock ?? '',
  salePrice: data.salePrice ?? '',
  vat: data.vat ?? 'IVA_19',
  vaccineId: data.vaccineId
});

const ProductDialog = forwardRef(function ProductDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vaccines, setVaccines] = useState([]);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY });
  const [prdId, type] = useWatch({ control: methods.control, name: ['prdId', 'type'] });
  const editing = Boolean(prdId);

  // Al crear, si maneja lotes sigue al tipo: los productos de venta no (decisión aprobada 5).
  useEffect(() => {
    if (open && !editing) methods.setValue('tracksLots', type !== 'RETAIL');
    if (type !== 'VACCINE') methods.setValue('vaccineId', null);
  }, [open, editing, type, methods]);

  const loadVaccines = async (includeId) => {
    try {
      const { data } = await vaccinesApi.select(includeId ? { includeId } : {});
      setVaccines(data);
    } catch {
      setVaccines([]);
    }
  };

  useImperativeHandle(ref, () => ({
    newItem() {
      idempotencyKey.current = newIdempotencyKey();
      methods.reset(EMPTY);
      setOpen(true);
      loadVaccines();
    },
    async editItem(row) {
      idempotencyKey.current = null;
      methods.reset({ ...EMPTY, prdId: row.prdId });
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await getProductAPI(row.prdId);
        methods.reset(toForm(data));
        loadVaccines(data.vaccineId);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar el producto.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  const onSubmit = methods.handleSubmit(async ({ tracksLots, minStock, ...values }) => {
    try {
      const body = {
        ...values,
        minStock: minStock ? quantityText(minStock) : null,
        salePrice: values.salePrice || null,
        ...(editing ? {} : { tracksLots })
      };
      const { data } = await saveProductAPI(body, idempotencyKey.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar el producto.'));
    }
  });

  return (
    <BaseDialog
      open={open}
      title={editing ? 'Editar producto' : 'Nuevo producto'}
      onClose={() => setOpen(false)}
      onSubmit={onSubmit}
      loading={loading}
      saving={methods.formState.isSubmitting}
      maxWidth="md"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <FormSection title="Producto">
            <Grid size={HALF}>
              <SearchSelect name="type" label="Tipo" options={PRODUCT_TYPE_OPTIONS} rules={{ required: 'Elige el tipo.' }} />
            </Grid>
            <Grid size={HALF}>
              <SearchSelect
                name="unit"
                label="Unidad"
                options={UNIT_OPTIONS}
                rules={{ required: 'Elige la unidad.' }}
                helperText="Todo entra y sale en esta unidad."
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <GenericFormSection fields={TEXT_FIELDS} />
            </Grid>
            {type === 'VACCINE' && (
              <Grid size={{ xs: 12 }}>
                <SearchSelect
                  name="vaccineId"
                  label="Vacuna del catálogo (opcional)"
                  options={vaccines}
                  helperText="Si la ligas, al vacunar se elige el lote de este producto y se descuenta al cerrar la vacunación."
                />
              </Grid>
            )}
          </FormSection>
          <FormSection title="Inventario y venta">
            <Grid size={{ xs: 12 }}>
              {editing ? (
                <Typography variant="body2" color="text.secondary">
                  {methods.getValues('tracksLots') ? 'Maneja lotes con vencimiento.' : 'No maneja lotes.'} Esto no se cambia después de
                  crearlo.
                </Typography>
              ) : (
                <SwitchField
                  name="tracksLots"
                  label="Maneja lotes con vencimiento"
                  helperText="Cada entrada pide el lote y su vencimiento. No se cambia después de crear el producto."
                />
              )}
            </Grid>
            <Grid size={HALF}>
              <TextInput
                name="minStock"
                label="Stock mínimo (opcional)"
                helperText="Con este stock o menos, el producto aparece en Stock bajo."
                rules={{ validate: (value) => MIN_STOCK.test(String(value ?? '').trim()) || 'Escribe un número con máximo dos decimales.' }}
              />
            </Grid>
            <Grid size={HALF}>
              <MoneyField name="salePrice" label="Precio de venta con IVA (opcional)" />
            </Grid>
            <Grid size={HALF}>
              <SearchSelect name="vat" label="IVA al vender" options={VAT_OPTIONS} rules={{ required: 'Elige el IVA.' }} helperText="Lo define el contador de la clínica." />
            </Grid>
          </FormSection>
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

ProductDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default ProductDialog;
