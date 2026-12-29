// Rango de fechas controlado (sin react-hook-form), pensado para filtros de listados: `value` es
// { from, to } en "AAAA-MM-DD" y `onChange` recibe el rango nuevo. El servidor lo aplica con
// dateRangeFilter (inclusivo en los dos extremos). "Hasta" no puede ser anterior a "Desde".
// En el teléfono los dos campos van uno debajo del otro.
import PropTypes from 'prop-types';
import { Stack } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import useDateDraft from 'hooks/useDateDraft';
import { parseDateOnly, toDateOnly } from 'utils/dateValue';

// Una fecha a medio escribir no cambia el rango hasta completarse.
const toStored = (date) => toDateOnly(date) ?? '';

export default function DateRangeField({ value = {}, onChange, fromLabel = 'Desde', toLabel = 'Hasta', disabled }) {
  const [from, setFromDraft] = useDateDraft(value.from, toStored, parseDateOnly);
  const [to, setToDraft] = useDateDraft(value.to, toStored, parseDateOnly);
  const drafts = { from: setFromDraft, to: setToDraft };
  const change = (key) => (date) => {
    drafts[key](date);
    onChange({ ...value, [key]: toStored(date) });
  };
  const textField = { fullWidth: true };

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ width: '100%' }}>
      <DatePicker
        label={fromLabel}
        value={from}
        onChange={change('from')}
        maxDate={parseDateOnly(value.to) ?? undefined}
        disabled={disabled}
        slotProps={{ textField, field: { clearable: true } }}
      />
      <DatePicker
        label={toLabel}
        value={to}
        onChange={change('to')}
        minDate={parseDateOnly(value.from) ?? undefined}
        disabled={disabled}
        slotProps={{ textField, field: { clearable: true } }}
      />
    </Stack>
  );
}

DateRangeField.propTypes = {
  value: PropTypes.shape({ from: PropTypes.string, to: PropTypes.string }),
  onChange: PropTypes.func.isRequired,
  fromLabel: PropTypes.string,
  toLabel: PropTypes.string,
  disabled: PropTypes.bool
};
