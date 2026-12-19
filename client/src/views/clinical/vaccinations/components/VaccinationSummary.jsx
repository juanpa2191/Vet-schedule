// Lectura de una vacunación (ADR-0011): solo lo que tiene valor.
import PropTypes from 'prop-types';
import { Grid } from '@mui/material';
import LabelValue from 'ui-component/display/LabelValue';
import { fDateOnly } from 'utils/formatDate';

const HALF = { xs: 12, sm: 6 };

export default function VaccinationSummary({ vaccination: v }) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <LabelValue label="Vacuna" value={v.vaccineName} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Laboratorio" value={v.laboratory} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Lote" value={v.lot} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Vencimiento del lote" value={v.lotExpiry ? fDateOnly(v.lotExpiry) : null} />
      </Grid>
      <Grid size={HALF}>
        <LabelValue label="Próxima dosis" value={v.nextDoseDate ? fDateOnly(v.nextDoseDate) : null} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <LabelValue label="Observaciones" value={v.notes} sx={{ whiteSpace: 'pre-line' }} />
      </Grid>
    </Grid>
  );
}

VaccinationSummary.propTypes = { vaccination: PropTypes.object.isRequired };
