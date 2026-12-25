// Desparasitaciones de la mascota (ADR-0021, decisión 9): la última interna y la última externa, con su
// próxima fecha, y debajo las anteriores. Solo las cerradas; las abiertas están en la historia clínica.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { Grid, List, ListItem, ListItemText } from '@mui/material';
import { getPetDewormingsAPI } from 'api/requests/dewormingsApi';
import SubCard from 'ui-component/cards/SubCard';
import EmptyState from 'ui-component/display/EmptyState';
import LabelValue from 'ui-component/display/LabelValue';
import Spinner from 'ui-component/display/Spinner';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { latestByKind, TYPE_LABELS } from '../dewormingTerms';

const HALF = { xs: 12, sm: 6 };
const latestText = (row) =>
  row ? [`${fDateTime(row.attendedAt)} · ${row.productName}`, row.nextDate ? `próxima: ${fDateOnly(row.nextDate)}` : 'sin próxima fecha'].join(' · ') : 'Sin registro';

export default function DewormingCard({ petId, reloadKey = 0, action }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPetDewormingsAPI(petId)
      .then(({ data }) => active && setRows(data))
      .catch(() => active && setRows([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [petId, reloadKey]);

  const latest = latestByKind(rows);
  let content = (
    <>
      <Grid container spacing={2} sx={{ mb: 1 }}>
        <Grid size={HALF}>
          <LabelValue label="Última interna" value={latestText(latest.INTERNAL)} />
        </Grid>
        <Grid size={HALF}>
          <LabelValue label="Última externa" value={latestText(latest.EXTERNAL)} />
        </Grid>
      </Grid>
      <List dense disablePadding>
        {rows.map((row) => (
          <ListItem key={row.clrId} disableGutters>
            <ListItemText
              primary={`${TYPE_LABELS[row.type] ?? row.type} · ${row.productName} · ${fDateTime(row.attendedAt)}`}
              secondary={[row.nextDate ? `Próxima: ${fDateOnly(row.nextDate)}` : 'Sin próxima fecha', row.dose, row.vetName].filter(Boolean).join(' · ')}
            />
          </ListItem>
        ))}
      </List>
    </>
  );
  if (loading) content = <Spinner label="Cargando desparasitaciones…" />;
  else if (rows.length === 0)
    content = <EmptyState title="Sin desparasitaciones cerradas" description="Las desparasitaciones aparecen aquí cuando el veterinario las cierra." />;

  return (
    <SubCard title="Desparasitaciones" action={action}>
      {content}
    </SubCard>
  );
}

DewormingCard.propTypes = { petId: PropTypes.string.isRequired, reloadKey: PropTypes.number, action: PropTypes.node };
