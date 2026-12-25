// Tarjeta de una cita en la sala de espera (ADR-0022, decisión 5): la mascota (con su foto, ADR-0020, o su
// inicial si no tiene), el propietario, el veterinario, el tipo y el motivo; la hora según la columna
// (cita, llegada y espera, desde cuándo en atención) y las marcas de urgente y sin cita. Las acciones las
// decide la página con los permisos y las que el servidor permite.
import PropTypes from 'prop-types';
import { Box, Button, Chip, Link, Paper, Stack, Typography } from '@mui/material';
import PetAvatar from 'views/clinical/pets/components/PetAvatar';
import { STATE_LABELS, timeOf, TYPE_LABELS, URGENT_LABEL, WALK_IN_LABEL, waitText } from '../appointmentTerms';

const timeLine = (apt, column) => {
  if (column === 'upcoming') return `Cita ${timeOf(apt.start)} · ${STATE_LABELS[apt.state] ?? apt.state}`;
  if (column === 'waiting') return `Llegó ${timeOf(apt.arrivedAt)} · ${waitText(apt.waitingMinutes)}`;
  if (column === 'inAttention') return `En atención desde ${timeOf(apt.attentionStartedAt)}`;
  return apt.hasSale ? 'Atendido · con venta' : 'Atendido';
};

export default function WaitingRoomCard({ apt, column, actions = [], onOpen }) {
  const urgent = column === 'waiting' && apt.urgent;
  return (
    <Paper component="article" aria-label={apt.petName} variant="outlined" sx={{ p: 1.5, borderColor: urgent ? 'error.main' : undefined }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <PetAvatar petId={apt.petId} photoAttId={apt.petPhotoAttId ?? null} name={apt.petName ?? ''} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Link component="button" type="button" variant="subtitle1" underline="hover" onClick={onOpen} sx={{ textAlign: 'left', fontWeight: 600 }}>
            {apt.petName}
          </Link>
          <Typography variant="body2" color="text.secondary">
            {[apt.ownerName, apt.petRecordNumber ? `historia ${apt.petRecordNumber}` : null].filter(Boolean).join(' · ')}
          </Typography>
          <Typography variant="body2">{[TYPE_LABELS[apt.type] ?? apt.type, apt.vetName].filter(Boolean).join(' · ')}</Typography>
          {apt.reason && (
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
              {apt.reason}
            </Typography>
          )}
          <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600 }}>
            {timeLine(apt, column)}
          </Typography>
          {(urgent || apt.walkIn) && (
            <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 0.5, flexWrap: 'wrap' }}>
              {urgent && <Chip size="small" color="error" label={URGENT_LABEL} />}
              {apt.walkIn && <Chip size="small" variant="outlined" label={WALK_IN_LABEL} />}
            </Stack>
          )}
        </Box>
      </Stack>
      {actions.length > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.5, flexWrap: 'wrap' }}>
          {actions.map((action) => (
            <Button
              key={action.label}
              variant={action.primary ? 'contained' : 'outlined'}
              color={action.danger ? 'error' : 'primary'}
              onClick={action.onClick}
              sx={{ minHeight: 44 }}
            >
              {action.label}
            </Button>
          ))}
        </Stack>
      )}
    </Paper>
  );
}

WaitingRoomCard.propTypes = {
  apt: PropTypes.object.isRequired,
  column: PropTypes.oneOf(['upcoming', 'waiting', 'inAttention', 'attended']).isRequired,
  actions: PropTypes.arrayOf(PropTypes.shape({ label: PropTypes.string, onClick: PropTypes.func, primary: PropTypes.bool, danger: PropTypes.bool })),
  onOpen: PropTypes.func.isRequired
};
