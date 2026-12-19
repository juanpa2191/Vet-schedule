// Carnet de vacunas de la mascota (ADR-0011, decisión 6): las vacunaciones cerradas, la más reciente
// primero, con la próxima dosis. Las abiertas aparecen en la historia clínica hasta que se cierran.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { List, ListItem, ListItemText } from '@mui/material';
import { getPetVaccinationsAPI } from 'api/requests/vaccinationsApi';
import SubCard from 'ui-component/cards/SubCard';
import EmptyState from 'ui-component/display/EmptyState';
import Spinner from 'ui-component/display/Spinner';
import { fDateOnly, fDateTime } from 'utils/formatDate';

export default function VaccinationCard({ petId, reloadKey = 0, action }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPetVaccinationsAPI(petId)
      .then(({ data }) => active && setRows(data))
      .catch(() => active && setRows([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [petId, reloadKey]);

  let content = (
    <List dense disablePadding>
      {rows.map((row) => (
        <ListItem key={row.clrId} disableGutters>
          <ListItemText
            primary={`${row.vaccineName} · ${fDateTime(row.attendedAt)}`}
            secondary={[
              row.nextDoseDate ? `Próxima dosis: ${fDateOnly(row.nextDoseDate)}` : 'Sin próxima dosis',
              row.lot ? `Lote ${row.lot}` : null,
              row.vetName
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        </ListItem>
      ))}
    </List>
  );
  if (loading) content = <Spinner label="Cargando vacunas…" />;
  else if (rows.length === 0)
    content = <EmptyState title="Sin vacunas cerradas" description="Las vacunas aparecen aquí cuando el veterinario las cierra." />;

  return (
    <SubCard title="Carnet de vacunas" action={action}>
      {content}
    </SubCard>
  );
}

VaccinationCard.propTypes = { petId: PropTypes.string.isRequired, reloadKey: PropTypes.number, action: PropTypes.node };
