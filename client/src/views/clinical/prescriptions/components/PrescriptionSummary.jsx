// Lectura de una fórmula (ADR-0012): número, diagnóstico, medicamentos en orden y observaciones.
import PropTypes from 'prop-types';
import { Grid, List, ListItem, ListItemText } from '@mui/material';
import LabelValue from 'ui-component/display/LabelValue';
import { itemText } from '../prescriptionTerms';

export default function PrescriptionSummary({ prescription: p }) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 4 }}>
        <LabelValue label="Número" value={p.number ? `N.º ${p.number}` : null} />
      </Grid>
      <Grid size={{ xs: 12, sm: 8 }}>
        <LabelValue label="Diagnóstico" value={p.diagnosis} sx={{ whiteSpace: 'pre-line' }} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <LabelValue
          label="Medicamentos"
          value={
            p.items.length ? (
              <List dense disablePadding>
                {p.items.map((item) => (
                  <ListItem key={item.order} disableGutters>
                    <ListItemText primary={`${item.order}. ${itemText(item)}`} secondary={item.instructions} />
                  </ListItem>
                ))}
              </List>
            ) : null
          }
        />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <LabelValue label="Observaciones" value={p.notes} sx={{ whiteSpace: 'pre-line' }} />
      </Grid>
    </Grid>
  );
}

PrescriptionSummary.propTypes = { prescription: PropTypes.object.isRequired };
