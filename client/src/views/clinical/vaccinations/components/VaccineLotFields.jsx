// Lote de la vacuna (ADR-0016, decisión 8). Si la vacuna del catálogo tiene productos en el inventario,
// se elige el lote de la lista (el que vence primero arriba) y el servidor copia laboratorio, número y
// vencimiento; al cerrar descuenta una dosis de ese lote. Si no tiene, o la vacuna es escrita, los datos
// del lote se escriben a mano como antes (ADR-0011). Va dentro del FormProvider de la vacunación.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Grid } from '@mui/material';
import { getVaccinationLotsAPI } from 'api/requests/vaccinationsApi';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import DateField from 'ui-component/forms/DateField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { fDateOnly } from 'utils/formatDate';

const HALF = { xs: 12, sm: 6 };
const max = (value) => ({ maxLength: { value, message: `Máximo ${value} caracteres.` } });
const MANUAL_FIELDS = [
  { name: 'laboratory', label: 'Laboratorio', rules: max(80), grid: HALF },
  { name: 'lot', label: 'Lote', rules: max(40), grid: HALF }
];

/** El lote ya guardado (en una corrección puede no tener existencias y no venir en la lista). */
const savedLotOption = (saved) =>
  saved?.lotId
    ? {
        value: saved.lotId,
        label: [`Lote ${saved.lot ?? ''}`, saved.lotExpiry ? `vence ${fDateOnly(saved.lotExpiry)}` : null, 'el registrado']
          .filter(Boolean)
          .join(' · ')
      }
    : null;

export default function VaccineLotFields({ attendedAt, saved, showExpiry = true }) {
  const { control, setValue } = useFormContext();
  const [vaccineMode, vaccineId] = useWatch({ control, name: ['vaccineMode', 'vaccineId'] });
  const [inventory, setInventory] = useState({ required: false, lots: [] });

  useEffect(() => {
    if (vaccineMode !== 'catalog' || !vaccineId) {
      setInventory({ required: false, lots: [] });
      return undefined;
    }
    let active = true;
    getVaccinationLotsAPI(vaccineId, attendedAt)
      .then(({ data }) => active && setInventory(data))
      .catch(() => active && setInventory({ required: false, lots: [] }));
    return () => {
      active = false;
    };
  }, [vaccineMode, vaccineId, attendedAt]);

  // Sin inventario para esta vacuna, no viaja ningún lote del inventario.
  useEffect(() => {
    if (!inventory.required) setValue('lotId', null);
  }, [inventory.required, setValue]);

  if (inventory.required) {
    const savedOption = savedLotOption(saved);
    const options =
      savedOption && !inventory.lots.some((lot) => lot.value === savedOption.value) ? [savedOption, ...inventory.lots] : inventory.lots;
    return (
      <SearchSelect
        name="lotId"
        label="Lote del inventario"
        options={options}
        rules={{ required: 'Elige el lote del inventario.' }}
        helperText="El que vence primero aparece arriba. El laboratorio, el número y el vencimiento se toman del lote."
        noOptionsText="No hay lotes con existencias de esta vacuna"
      />
    );
  }

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <GenericFormSection fields={MANUAL_FIELDS} />
      </Grid>
      {showExpiry && (
        <Grid size={HALF}>
          <DateField name="lotExpiry" label="Vencimiento del lote" helperText="Opcional." />
        </Grid>
      )}
    </Grid>
  );
}

VaccineLotFields.propTypes = {
  attendedAt: PropTypes.string,
  saved: PropTypes.shape({ lotId: PropTypes.string, lot: PropTypes.string, lotExpiry: PropTypes.string }),
  showExpiry: PropTypes.bool
};
