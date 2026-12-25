// Horas libres de un veterinario un día (ADR-0019, decisión 6): lo que deja el horario de la clínica y
// el suyo, sin festivos, cierres, ausencias ni sus otras citas. Un clic pone esa hora en el formulario.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { listFreeSlotsAPI } from 'api/requests/schedulesApi';
import { fDateOnly } from 'utils/formatDate';

const MAX_SHOWN = 24;

export default function FreeSlots({ vetId, date, minutes, selected, onPick }) {
  const [state, setState] = useState({ status: 'idle', slots: [] });

  useEffect(() => {
    if (!vetId || !date || !minutes || minutes < 5) {
      setState({ status: 'idle', slots: [] });
      return undefined;
    }
    let active = true;
    setState((prev) => ({ ...prev, status: 'loading' }));
    listFreeSlotsAPI({ vetId, date, minutes })
      .then(({ data }) => active && setState({ status: 'ready', slots: data }))
      .catch(() => active && setState({ status: 'error', slots: [] }));
    return () => {
      active = false;
    };
  }, [vetId, date, minutes]);

  if (state.status === 'idle' || state.status === 'error') return null;
  if (state.status === 'ready' && state.slots.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" data-testid="free-slots">
        No hay horas libres el {fDateOnly(date)}. Prueba otro día u otro veterinario.
      </Typography>
    );
  }
  return (
    <Stack spacing={1} data-testid="free-slots">
      <Typography variant="body2" color="text.secondary">
        Horas libres el {fDateOnly(date)}
      </Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
        {state.slots.slice(0, MAX_SHOWN).map((slot) => (
          <Chip
            key={slot.start}
            label={slot.label}
            clickable
            color={selected && new Date(selected).getTime() === new Date(slot.start).getTime() ? 'primary' : 'default'}
            onClick={() => onPick(slot.start)}
            sx={{ minHeight: 36 }}
          />
        ))}
      </Stack>
    </Stack>
  );
}

FreeSlots.propTypes = {
  vetId: PropTypes.string,
  date: PropTypes.string,
  minutes: PropTypes.number,
  selected: PropTypes.string,
  onPick: PropTypes.func.isRequired
};
