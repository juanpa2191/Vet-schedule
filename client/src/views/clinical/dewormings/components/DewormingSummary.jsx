// Lectura de una desparasitación (ADR-0021): solo lo que tiene valor.
import PropTypes from 'prop-types';
import { Grid } from '@mui/material';
import LabelValue from 'ui-component/display/LabelValue';
import { fDateOnly } from 'utils/formatDate';
import { UNIT_OPTIONS } from 'views/inventory/inventoryTerms';
import { ROUTE_LABELS, TYPE_LABELS } from '../dewormingTerms';

const HALF = { xs: 12, sm: 6 };
const readable = (value) => (value ? String(value).replace('.', ',') : null);
const unitLabel = (unit) => UNIT_OPTIONS.find((option) => option.value === unit)?.label ?? '';

export default function DewormingSummary({ deworming: d }) {
  const quantity = d.quantity ? `${readable(d.quantity)} ${unitLabel(d.unit)}`.trim() : null;
  const lot = d.lotId ? [d.lot ? `Lote ${d.lot}` : 'Sin lote', d.lotExpiry ? `vence ${fDateOnly(d.lotExpiry)}` : null].filter(Boolean).join(' · ') : null;
  return (
    <Grid container spacing={2}>
      <Grid size={HALF}>
        <LabelValue label="Tipo" value={TYPE_LABELS[d.type] ?? d.type} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Producto" value={d.productName} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Lote del inventario" value={lot} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Cantidad usada" value={quantity} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Dosis" value={d.dose} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Vía" value={ROUTE_LABELS[d.route] ?? d.route} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Peso" value={d.weightKg ? `${readable(d.weightKg)} kg` : null} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Próxima desparasitación" value={d.nextDate ? fDateOnly(d.nextDate) : null} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <LabelValue label="Observaciones" value={d.observations} sx={{ whiteSpace: 'pre-line' }} />
      </Grid>
    </Grid>
  );
}

DewormingSummary.propTypes = { deworming: PropTypes.object.isRequired };
