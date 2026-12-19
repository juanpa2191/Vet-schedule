// Fecha y hora conectada a react-hook-form (DEC-009). El usuario elige en su hora local; el
// formulario guarda el ISO en UTC que recibe el servidor (o null).
import PropTypes from 'prop-types';
import { useController, useFormContext } from 'react-hook-form';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { parseDateTime, toIsoDateTime } from 'utils/dateValue';

export default function DateTimeField({ name, label, rules, helperText, disabled, disableFuture, disablePast }) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({
    name,
    control,
    rules: {
      ...rules,
      validate: { complete: (value) => value !== 'invalid' || 'Escribe una fecha y hora válidas.', ...rules?.validate }
    }
  });

  return (
    <DateTimePicker
      label={label}
      value={field.value === 'invalid' ? null : parseDateTime(field.value)}
      onChange={(date) => field.onChange(date === null ? null : (toIsoDateTime(date) ?? 'invalid'))}
      inputRef={field.ref}
      ampm={false}
      disableFuture={disableFuture}
      disablePast={disablePast}
      disabled={disabled}
      slotProps={{
        textField: {
          name: field.name,
          onBlur: field.onBlur,
          required: Boolean(rules?.required),
          error: Boolean(fieldState.error),
          helperText: fieldState.error?.message ?? helperText,
          fullWidth: true
        },
        field: { clearable: !rules?.required }
      }}
    />
  );
}

DateTimeField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  helperText: PropTypes.node,
  disabled: PropTypes.bool,
  disableFuture: PropTypes.bool,
  disablePast: PropTypes.bool
};
