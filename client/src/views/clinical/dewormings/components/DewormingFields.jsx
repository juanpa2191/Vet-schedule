// Campos de la desparasitación (ADR-0021), dentro de un FormProvider: tipo, producto del inventario
// (lote con su stock y cantidad usada, que se descuenta al cerrar) o escrito, dosis, vía, peso, próxima
// fecha y observaciones. Con `suggest`, la próxima fecha la sugiere el servidor según el tipo y los días de
// la clínica; el veterinario la puede cambiar. Lo usan el diálogo de desparasitación y atender una cita.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Grid } from '@mui/material';
import { getDewormingLotsAPI, previewDewormingNextDateAPI } from 'api/requests/dewormingsApi';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateField from 'ui-component/forms/DateField';
import MeasureField from 'ui-component/forms/MeasureField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { fDateOnly } from 'utils/formatDate';
import { UNIT_OPTIONS } from 'views/inventory/inventoryTerms';
import { PRODUCT_MODES, ROUTE_OPTIONS, TYPE_OPTIONS } from '../dewormingTerms';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const OTHER_FIELDS = [
  {
    name: 'productOther',
    label: 'Nombre del producto',
    rules: { required: 'Escribe el nombre del producto.', minLength: { value: 2, message: 'Mínimo 2 caracteres.' }, ...max(150) }
  }
];
const DOSE_FIELDS = [{ name: 'dose', label: 'Dosis indicada', rules: max(120), helperText: 'Por ejemplo, 1 tableta de 10–20 kg.' }];
const NOTES_FIELDS = [{ name: 'observations', label: 'Observaciones', type: 'textarea', rules: max(1000) }];
const unitLabel = (unit) => UNIT_OPTIONS.find((option) => option.value === unit)?.label ?? '';
const readable = (value) => String(value ?? '').replace('.', ',');

/** El lote ya guardado (en una corrección puede no tener existencias y no venir en la lista). */
const savedLotOption = (saved) =>
  saved?.lotId
    ? {
        value: saved.lotId,
        label: [saved.productName, saved.lot ? `lote ${saved.lot}` : 'sin lote', 'el registrado'].filter(Boolean).join(' · '),
        unit: saved.unit
      }
    : null;

export default function DewormingFields({ attendedAt, saved, suggest = false, showNotes = true }) {
  const { control, setValue } = useFormContext();
  const [type, productMode, lotId] = useWatch({ control, name: ['type', 'productMode', 'lotId'] });
  const [lots, setLots] = useState([]);
  const [suggestion, setSuggestion] = useState(null);

  useEffect(() => {
    let active = true;
    getDewormingLotsAPI(attendedAt)
      .then(({ data }) => active && setLots(data))
      .catch(() => active && setLots([]));
    return () => {
      active = false;
    };
  }, [attendedAt]);

  // La sugerencia de la próxima fecha llega del servidor al elegir el tipo (ADR-0021, decisión 3).
  useEffect(() => {
    if (!suggest || !type) {
      setSuggestion(null);
      return undefined;
    }
    let active = true;
    previewDewormingNextDateAPI(type, attendedAt)
      .then(({ data }) => {
        if (!active) return;
        setSuggestion(data.nextDate);
        if (data.nextDate) setValue('nextDate', data.nextDate, { shouldDirty: true });
      })
      .catch(() => active && setSuggestion(null));
    return () => {
      active = false;
    };
  }, [suggest, type, attendedAt, setValue]);

  const savedOption = savedLotOption(saved);
  const options = savedOption && !lots.some((lot) => lot.value === savedOption.value) ? [savedOption, ...lots] : lots;
  const selected = options.find((lot) => lot.value === lotId);
  const unit = unitLabel(selected?.unit);

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <RadioGroupField name="type" label="Tipo" options={TYPE_OPTIONS} rules={{ required: 'Elige el tipo.' }} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <RadioGroupField name="productMode" label="Producto" options={PRODUCT_MODES} />
      </Grid>
      {productMode === 'inventory' ? (
        <>
          <Grid size={{ xs: 12 }}>
            <SearchSelect
              name="lotId"
              label="Lote del inventario"
              options={options}
              rules={{ required: 'Elige el lote del inventario.' }}
              helperText="Medicamentos con existencias; el que vence primero aparece arriba."
              noOptionsText="No hay medicamentos con existencias"
            />
          </Grid>
          <Grid size={HALF}>
            <MeasureField
              name="quantity"
              label="Cantidad usada"
              unit={unit}
              scale={2}
              rules={{ required: 'Escribe la cantidad usada.' }}
              helperText={selected?.stock ? `Disponible: ${readable(selected.stock)}. Se descuenta al cerrar.` : 'Se descuenta al cerrar.'}
            />
          </Grid>
        </>
      ) : (
        <Grid size={{ xs: 12 }}>
          <GenericFormSection fields={OTHER_FIELDS} />
        </Grid>
      )}
      <Grid size={{ xs: 12 }}>
        <GenericFormSection fields={DOSE_FIELDS} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <RadioGroupField name="route" label="Vía" options={ROUTE_OPTIONS} />
      </Grid>
      <Grid size={HALF}>
        <MeasureField name="weightKg" label="Peso" unit="kg" scale={3} helperText="Opcional. El de hoy." />
      </Grid>
      <Grid size={HALF}>
        <DateField
          name="nextDate"
          label="Próxima desparasitación"
          helperText={suggestion ? `Sugerida: ${fDateOnly(suggestion)}. Puedes cambiarla.` : 'Opcional. Posterior a la atención.'}
        />
      </Grid>
      {showNotes && (
        <Grid size={{ xs: 12 }}>
          <GenericFormSection fields={NOTES_FIELDS} />
        </Grid>
      )}
    </Grid>
  );
}

DewormingFields.propTypes = {
  attendedAt: PropTypes.string,
  saved: PropTypes.object,
  suggest: PropTypes.bool,
  showNotes: PropTypes.bool
};
