// Próximas citas de la mascota en su ficha (ADR-0013), con "Agendar cita". Un clic abre el detalle.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Chip, List, ListItemButton, ListItemText } from '@mui/material';
import { getPetUpcomingAppointmentsAPI } from 'api/requests/appointmentsApi';
import useCanDo from 'hooks/useCanDo';
import SubCard from 'ui-component/cards/SubCard';
import EmptyState from 'ui-component/display/EmptyState';
import Spinner from 'ui-component/display/Spinner';
import { fDateTime } from 'utils/formatDate';
import AppointmentDialog from './AppointmentDialog';
import AppointmentDetailDialog from './AppointmentDetailDialog';
import { STATE_CHIP_COLORS, STATE_LABELS, TYPE_LABELS } from '../appointmentTerms';

export default function UpcomingAppointments({ pet, reloadKey = 0, onChanged }) {
  const canDo = useCanDo();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const createDialog = useRef(null);
  const detailDialog = useRef(null);

  const load = useCallback(() => {
    setLoading(true);
    return getPetUpcomingAppointmentsAPI(pet.petId)
      .then(({ data }) => setRows(data))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [pet.petId]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const changed = () => {
    load();
    onChanged?.();
  };

  const canBook = canDo('clinical.appointments.create') && !pet.deceasedAt && pet.staId === 1;

  let content = (
    <List dense disablePadding>
      {rows.map((apt) => (
        <ListItemButton key={apt.aptId} onClick={() => detailDialog.current.open(apt.aptId, changed)} sx={{ px: 0 }}>
          <ListItemText
            primary={`${fDateTime(apt.start)} · ${TYPE_LABELS[apt.type]}`}
            secondary={[apt.vetName, apt.reason].filter(Boolean).join(' · ')}
          />
          <Chip size="small" color={STATE_CHIP_COLORS[apt.state]} label={STATE_LABELS[apt.state]} />
        </ListItemButton>
      ))}
    </List>
  );
  if (loading) content = <Spinner label="Cargando citas…" />;
  else if (rows.length === 0) content = <EmptyState title="Sin citas próximas" />;

  return (
    <SubCard
      title="Próximas citas"
      action={
        canBook ? (
          <Button
            size="small"
            variant="outlined"
            onClick={() => createDialog.current.open({ petId: pet.petId, petLabel: `${pet.name} · historia ${pet.recordNumber}` })}
          >
            Agendar cita
          </Button>
        ) : null
      }
    >
      {content}
      <AppointmentDialog ref={createDialog} onSaved={changed} />
      <AppointmentDetailDialog ref={detailDialog} />
    </SubCard>
  );
}

UpcomingAppointments.propTypes = {
  pet: PropTypes.shape({
    petId: PropTypes.string.isRequired,
    name: PropTypes.string,
    recordNumber: PropTypes.number,
    deceasedAt: PropTypes.string,
    staId: PropTypes.number
  }).isRequired,
  reloadKey: PropTypes.number,
  onChanged: PropTypes.func
};
