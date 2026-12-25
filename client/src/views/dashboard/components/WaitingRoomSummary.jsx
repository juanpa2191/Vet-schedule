// Sala de espera en el inicio (ADR-0022, decisión 6): cuántos esperan y la espera más larga, con el
// enlace a la sala. Solo aparece si alguien espera.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Chip, Stack } from '@mui/material';
import { listWaitingRoomAPI } from 'api/requests/appointmentsApi';
import SubCard from 'ui-component/cards/SubCard';
import { waitDuration } from 'views/clinical/appointments/appointmentTerms';

export default function WaitingRoomSummary() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    listWaitingRoomAPI()
      .then(({ data }) => setSummary({ count: data.waitingCount, longest: data.longestWaitMinutes, urgent: data.waiting.filter((apt) => apt.urgent).length }))
      .catch(() => setSummary(null));
  }, []);

  if (!summary?.count) return null;
  return (
    <SubCard
      title={summary.count === 1 ? 'Una mascota en la sala de espera' : `${summary.count} mascotas en la sala de espera`}
      action={
        <Button component={Link} to="/clinical/waitingRoom" size="small">
          Ir a la sala
        </Button>
      }
      sx={{ mb: 2 }}
    >
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip variant="outlined" color="warning" label={`La espera más larga: ${waitDuration(summary.longest)}`} />
        {summary.urgent > 0 && <Chip color="error" label={summary.urgent === 1 ? 'Una urgente' : `${summary.urgent} urgentes`} />}
      </Stack>
    </SubCard>
  );
}
