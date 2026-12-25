// Crear o editar el borrador de una venta (ADR-0017, decisiones 3 a 6): comprador (consumidor final o un
// propietario con su mascota), las atenciones cerradas sin cobrar como sugerencia y las líneas de
// servicios y productos. El precio sale del catálogo; cambiarlo o descontar pide el permiso de descuento.
// El servidor recalcula todo al guardar y otra vez al cobrar. Clave de idempotencia nueva al crear.
import PropTypes from 'prop-types';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { Alert, Box, Button, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { getOwnerAPI, getOwnersSelectAPI } from 'api/requests/ownersApi';
import { getProductsSelectAPI } from 'api/requests/productsApi';
import { getPendingChargesAPI, getSaleAPI, saveSaleAPI } from 'api/requests/salesApi';
import { servicesApi } from 'api/requests/servicesApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SubCard from 'ui-component/cards/SubCard';
import EditableList from 'ui-component/forms/EditableList';
import MoneyField from 'ui-component/forms/MoneyField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import TextInput from 'ui-component/forms/TextInput';
import { fDateTime } from 'utils/formatDate';
import { fMoneyText } from 'utils/formatNumber';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { linePreview, quantityRules, quantityText, sumPreview } from '../../billingTerms';

const MAX_LINES = 50;
const HALF = { xs: 12, sm: 6 };
const BUYER_OPTIONS = [
  { value: 'FINAL_CONSUMER', label: 'Consumidor final' },
  { value: 'OWNER', label: 'Propietario' }
];
const KIND_OPTIONS = [
  { value: 'SERVICE', label: 'Servicio' },
  { value: 'PRODUCT', label: 'Producto' }
];
const ATTENTION_LABELS = { CONSULTATION: 'Consulta', VACCINATION: 'Vacunación', DEWORMING: 'Desparasitación' };
const EMPTY_LINE = () => ({ kind: 'SERVICE', itemId: null, quantity: '1', unitPrice: '', discount: '', clrId: null, pltId: null, lotNumber: null });
const emptySale = () => ({ salId: null, buyerType: 'FINAL_CONSUMER', ownId: null, petId: null, notes: '', lines: [EMPTY_LINE()] });

const lineFromSuggestion = (line) => ({
  kind: line.kind,
  itemId: line.svcId ?? line.prdId,
  quantity: line.quantity,
  unitPrice: line.unitPrice,
  discount: '',
  clrId: line.clrId,
  pltId: line.pltId ?? null,
  lotNumber: line.lotNumber ?? null
});

const lineFromSale = (line) => ({
  kind: line.kind,
  itemId: line.svcId ?? line.prdId,
  quantity: line.quantity,
  unitPrice: line.unitPrice,
  discount: line.discount === '0.00' ? '' : line.discount,
  clrId: line.clrId,
  pltId: line.pltId,
  lotNumber: line.lotNumber
});

/** Servicio o producto de la fila; al elegirlo, el precio del catálogo llena el de la fila. */
function ItemCell({ name, label, index, services, loadProducts, catalog }) {
  const { control, setValue, getValues } = useFormContext();
  const kind = useWatch({ control, name: `lines.${index}.kind` });
  const itemId = useWatch({ control, name });
  const previous = useRef(itemId);
  const previousKind = useRef(kind);

  // Cambiar de servicio a producto (o al revés) deja la fila sin elegir.
  useEffect(() => {
    if (previousKind.current === kind) return;
    previousKind.current = kind;
    setValue(name, null);
    setValue(`lines.${index}.pltId`, null);
  }, [kind, name, index, setValue]);

  useEffect(() => {
    if (previous.current === itemId) return;
    previous.current = itemId;
    const option = itemId ? catalog.current[itemId] : null;
    if (!option) return;
    const price = kind === 'SERVICE' ? option.price : option.salePrice;
    if (price) setValue(`lines.${index}.unitPrice`, price, { shouldValidate: true });
    if (getValues(`lines.${index}.pltId`)) setValue(`lines.${index}.pltId`, null);
  }, [itemId, kind, index, catalog, setValue, getValues]);

  const lotNumber = getValues(`lines.${index}.lotNumber`);
  const helper = lotNumber ? `Lote ${lotNumber}` : undefined;
  if (kind === 'PRODUCT') {
    return (
      <SearchSelect
        name={name}
        label={label}
        loadOptions={loadProducts}
        rules={{ required: 'Elige el producto.' }}
        helperText={helper}
        noOptionsText="No hay productos activos"
      />
    );
  }
  return <SearchSelect name={name} label={label} options={services} rules={{ required: 'Elige el servicio.' }} noOptionsText="No hay servicios activos" />;
}

ItemCell.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.string,
  index: PropTypes.number.isRequired,
  services: PropTypes.array.isRequired,
  loadProducts: PropTypes.func.isRequired,
  catalog: PropTypes.object.isRequired
};

/** Total estimado de la fila (el servidor lo recalcula). */
function LineTotal({ index }) {
  const line = useWatch({ name: `lines.${index}` });
  const total = line ? linePreview(line) : null;
  return (
    <Typography variant="body2" sx={{ pt: { md: 2 }, textAlign: 'right' }}>
      {total ? fMoneyText(total) : '—'}
    </Typography>
  );
}
LineTotal.propTypes = { index: PropTypes.number.isRequired };

function SaleTotal() {
  const lines = useWatch({ name: 'lines' }) ?? [];
  const total = sumPreview(lines.map((line) => linePreview(line)));
  return (
    <Typography variant="h5" sx={{ textAlign: 'right' }}>
      Total: {fMoneyText(total)}
    </Typography>
  );
}

/** Mascotas del propietario elegido y sus atenciones por cobrar (decisión 6). */
function OwnerSection({ loadOwners, onAddCharge, chargedIds }) {
  const { control, setValue } = useFormContext();
  const ownId = useWatch({ control, name: 'ownId' });
  const petId = useWatch({ control, name: 'petId' });
  const [pets, setPets] = useState([]);
  const [charges, setCharges] = useState([]);

  useEffect(() => {
    let active = true;
    if (!ownId) {
      setPets([]);
      setCharges([]);
      return undefined;
    }
    Promise.all([getOwnerAPI(ownId), getPendingChargesAPI({ ownId })])
      .then(([owner, pending]) => {
        if (!active) return;
        setPets(owner.data.pets.filter((pet) => !pet.deceasedAt).map((pet) => ({ value: pet.petId, label: pet.name })));
        setCharges(pending.data);
      })
      .catch((err) => showError(apiErrorMessage(err, 'No se pudieron cargar las mascotas del propietario.')));
    return () => {
      active = false;
    };
  }, [ownId]);

  const visible = charges.filter((charge) => (!petId || charge.petId === petId) && !chargedIds.includes(charge.clrId));
  return (
    <>
      <Grid size={HALF}>
        <SearchSelect name="ownId" label="Propietario" loadOptions={loadOwners} rules={{ required: 'Elige el propietario.' }} noOptionsText="Escribe el nombre o el documento" />
      </Grid>
      <Grid size={HALF}>
        <SearchSelect name="petId" label="Mascota (opcional)" options={pets} disabled={!ownId} />
      </Grid>
      {visible.length > 0 && (
        <Grid size={{ xs: 12 }}>
          <SubCard title="Atenciones por cobrar">
            <List dense disablePadding>
              {visible.map((charge) => (
                <ListItem
                  key={charge.clrId}
                  disableGutters
                  secondaryAction={
                    <Button
                      size="small"
                      onClick={() => {
                        if (!petId) setValue('petId', charge.petId);
                        onAddCharge(charge);
                      }}
                    >
                      Agregar
                    </Button>
                  }
                >
                  <ListItemText
                    primary={`${ATTENTION_LABELS[charge.type] ?? charge.type} de ${charge.petName ?? '—'}`}
                    secondary={charge.lines.length ? fDateTime(charge.attendedAt) : `${fDateTime(charge.attendedAt)} · sin servicio de este tipo: agrégalo a mano`}
                  />
                </ListItem>
              ))}
            </List>
          </SubCard>
        </Grid>
      )}
    </>
  );
}

OwnerSection.propTypes = { loadOwners: PropTypes.func.isRequired, onAddCharge: PropTypes.func.isRequired, chargedIds: PropTypes.array.isRequired };

// newItem(initial?) · editItem(row). onSaved(salId, { charge }) abre el cobro si se pidió.
const SaleDialog = forwardRef(function SaleDialog({ onSaved }, ref) {
  const canDo = useCanDo();
  const canDiscount = canDo('billing.sales.discount');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [services, setServices] = useState([]);
  const key = useRef(null);
  const charge = useRef(false);
  // Opciones vistas (por id): precio e IVA del catálogo para llenar la fila.
  const catalog = useRef({});
  const methods = useForm({ defaultValues: emptySale() });
  const [salId, buyerType, lines] = useWatch({ control: methods.control, name: ['salId', 'buyerType', 'lines'] });
  const chargedIds = useMemo(() => (lines ?? []).map((line) => line.clrId).filter(Boolean), [lines]);

  const remember = (options) => {
    options.forEach((option) => {
      catalog.current[option.value] = option;
    });
    return options;
  };

  const loadServices = async () => {
    const { data } = await servicesApi.select();
    setServices(remember(data));
  };

  const loadProducts = useCallback(async (search) => remember((await getProductsSelectAPI(search)).data), []);
  const loadOwners = useCallback(async (search) => (await getOwnersSelectAPI(search, methods.getValues('ownId') || undefined)).data, [methods]);

  const start = async (values) => {
    methods.reset(values);
    setOpen(true);
    setLoading(true);
    try {
      await loadServices();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudieron cargar los servicios.'));
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    newItem(initial = {}) {
      key.current = newIdempotencyKey();
      start({ ...emptySale(), ...initial });
    },
    async editItem(row) {
      key.current = null;
      setOpen(true);
      setLoading(true);
      try {
        const [{ data }] = await Promise.all([getSaleAPI(row.salId), loadServices()]);
        methods.reset({
          salId: data.salId,
          buyerType: data.buyerType,
          ownId: data.ownId,
          petId: data.petId,
          notes: data.notes ?? '',
          lines: data.lines.map(lineFromSale)
        });
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar la venta.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  useEffect(() => {
    if (buyerType === 'FINAL_CONSUMER') {
      methods.setValue('ownId', null);
      methods.setValue('petId', null);
    }
  }, [buyerType, methods]);

  const addCharge = (pending) => {
    const current = methods.getValues('lines').filter((line) => line.itemId);
    const added = pending.lines.map(lineFromSuggestion);
    methods.setValue('lines', [...current, ...(added.length ? added : [{ ...EMPTY_LINE(), clrId: pending.clrId }])].slice(0, MAX_LINES));
  };

  const columns = useMemo(
    () => [
      { name: 'kind', label: 'Tipo', width: '0.8fr', render: ({ name, label }) => <SearchSelect name={name} label={label} options={KIND_OPTIONS} /> },
      {
        name: 'itemId',
        label: 'Servicio o producto',
        width: '2fr',
        render: (props) => <ItemCell {...props} services={services} loadProducts={loadProducts} catalog={catalog} />
      },
      { name: 'quantity', label: 'Cantidad', width: '0.7fr', render: ({ name, label }) => <TextInput name={name} label={label} rules={quantityRules()} /> },
      {
        name: 'unitPrice',
        label: 'Precio',
        width: '1fr',
        render: ({ name, label }) => <MoneyField name={name} label={label} rules={{ required: 'Falta el precio.' }} disabled={!canDiscount} />
      },
      ...(canDiscount ? [{ name: 'discount', label: 'Descuento', width: '0.9fr', render: ({ name, label }) => <MoneyField name={name} label={label} /> }] : []),
      { name: 'total', label: 'Total', width: '0.8fr', align: 'right', render: ({ index }) => <LineTotal index={index} /> }
    ],
    [services, loadProducts, canDiscount]
  );

  const submit = methods.handleSubmit(async (values) => {
    const body = {
      salId: values.salId,
      buyerType: values.buyerType,
      ownId: values.buyerType === 'OWNER' ? values.ownId : null,
      petId: values.buyerType === 'OWNER' ? values.petId : null,
      notes: values.notes?.trim() || null,
      lines: values.lines.map((line) => ({
        kind: line.kind,
        svcId: line.kind === 'SERVICE' ? line.itemId : null,
        prdId: line.kind === 'PRODUCT' ? line.itemId : null,
        pltId: line.kind === 'PRODUCT' ? line.pltId : null,
        clrId: line.clrId,
        quantity: quantityText(line.quantity),
        unitPrice: line.unitPrice || null,
        discount: line.discount || null
      }))
    };
    try {
      const { data } = await saveSaleAPI(body, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved(data.salId, { charge: charge.current });
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la venta.'));
    }
  });

  const saveAndCharge = (event) => {
    charge.current = true;
    submit(event);
  };
  const saveDraft = (event) => {
    charge.current = false;
    submit(event);
  };

  return (
    <BaseDialog
      open={open}
      title={salId ? 'Editar venta' : 'Nueva venta'}
      onClose={() => setOpen(false)}
      onSubmit={saveDraft}
      loading={loading}
      saving={methods.formState.isSubmitting}
      submitText="Guardar borrador"
      maxWidth="lg"
      fullScreenOnMobile
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}>
              <RadioGroupField name="buyerType" label="Se cobra a" options={BUYER_OPTIONS} />
            </Grid>
            {buyerType === 'OWNER' && <OwnerSection loadOwners={loadOwners} onAddCharge={addCharge} chargedIds={chargedIds} />}
          </Grid>
          {!canDiscount && <Alert severity="info">Los precios salen del catálogo. Cambiar un precio o descontar lo hace quien tiene ese permiso.</Alert>}
          <EditableList
            name="lines"
            title="Servicios y productos"
            rowLabel="Línea"
            addLabel="Agregar línea"
            columns={columns}
            newRow={EMPTY_LINE}
            min={1}
            minMessage="Agrega al menos un servicio o producto."
            max={MAX_LINES}
          />
          <SaleTotal />
          <TextInput name="notes" label="Observaciones (opcional)" type="textarea" maxLength={500} />
          {canDo('billing.sales.confirm') && (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" color="success" onClick={saveAndCharge} disabled={methods.formState.isSubmitting}>
                Guardar y cobrar
              </Button>
            </Box>
          )}
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
});

SaleDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default SaleDialog;
