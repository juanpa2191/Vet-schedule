// Editor de la semana de atención (ADR-0019): por día, hasta 4 tramos de apertura y cierre. "Festivos"
// es la fila de los días festivos de Colombia; vacía, la clínica no atiende ese día. Móvil primero
// (DEC-040): cada día es un bloque con sus tramos uno debajo de otro.
import PropTypes from 'prop-types';
import { Button, Divider, IconButton, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { MAX_RANGES_PER_DAY, rangesText, WEEKDAY_LABELS, WEEKDAYS } from '../schedulesTerms';

const TIME_INPUT = { step: 300 };

export default function WeekHoursEditor({ week, onChange, disabled = false }) {
  const setDay = (weekday, ranges) => onChange({ ...week, [weekday]: ranges });
  const setRange = (weekday, index, field, value) =>
    setDay(
      weekday,
      week[weekday].map((range, i) => (i === index ? { ...range, [field]: value } : range))
    );

  return (
    <Stack divider={<Divider flexItem />} spacing={1.5}>
      {WEEKDAYS.map((weekday) => {
        const ranges = week[weekday] ?? [];
        const label = WEEKDAY_LABELS[weekday];
        return (
          <Stack key={weekday} spacing={1} data-testid={`week-day-${weekday}`}>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="subtitle1">{label}</Typography>
              {disabled ? (
                <Typography variant="body2" color="text.secondary">
                  {rangesText(ranges)}
                </Typography>
              ) : (
                ranges.length < MAX_RANGES_PER_DAY && (
                  <Button
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => setDay(weekday, [...ranges, { open: ranges.length ? '' : '08:00', close: ranges.length ? '' : '18:00' }])}
                    aria-label={`Agregar tramo el ${label.toLowerCase()}`}
                  >
                    Tramo
                  </Button>
                )
              )}
            </Stack>
            {!disabled && !ranges.length && (
              <Typography variant="body2" color="text.secondary">
                Cerrado
              </Typography>
            )}
            {!disabled &&
              ranges.map((range, index) => (
                <Stack key={index} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <TextField
                    type="time"
                    size="small"
                    label="Abre"
                    value={range.open}
                    onChange={(event) => setRange(weekday, index, 'open', event.target.value)}
                    slotProps={{ htmlInput: { ...TIME_INPUT, 'aria-label': `${label}, tramo ${index + 1}, abre` }, inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    type="time"
                    size="small"
                    label="Cierra"
                    value={range.close}
                    onChange={(event) => setRange(weekday, index, 'close', event.target.value)}
                    slotProps={{ htmlInput: { ...TIME_INPUT, 'aria-label': `${label}, tramo ${index + 1}, cierra` }, inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                  />
                  <IconButton
                    aria-label={`Quitar tramo ${index + 1} del ${label.toLowerCase()}`}
                    onClick={() => setDay(weekday, ranges.filter((_, i) => i !== index))}
                    sx={{ minWidth: 44, minHeight: 44 }}
                  >
                    <DeleteOutlineIcon />
                  </IconButton>
                </Stack>
              ))}
          </Stack>
        );
      })}
    </Stack>
  );
}

WeekHoursEditor.propTypes = {
  week: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool
};
