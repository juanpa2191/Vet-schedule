// Cantidad entera (unidades, días, cuotas) conectada a react-hook-form. El valor del formulario es
// un Number entero o null. Para dinero o porcentajes se usa MoneyField o PercentField (DEC-024).
import PropTypes from 'prop-types';
import { useController, useFormContext } from 'react-hook-form';
import { TextField } from '@mui/material';

export default function NumberField({ name, label, rules, min, max, helperText, ...rest }) {
  const { control } = useFormContext();
  const rangeRules = {
    ...(min !== undefined ? { min: { value: min, message: `El mínimo es ${min}.` } } : {}),
    ...(max !== undefined ? { max: { value: max, message: `El máximo es ${max}.` } } : {})
  };
  const { field, fieldState } = useController({ name, control, rules: { ...rangeRules, ...rules } });

  const handleChange = (event) => {
    const digits = event.target.value.replace(min !== undefined && min >= 0 ? /\D/g : /[^\d-]/g, '');
    field.onChange(digits === '' || digits === '-' ? null : Number.parseInt(digits, 10));
  };

  return (
    <TextField
      {...rest}
      name={field.name}
      inputRef={field.ref}
      value={field.value ?? ''}
      onChange={handleChange}
      onBlur={field.onBlur}
      label={label}
      required={Boolean(rules?.required)}
      error={Boolean(fieldState.error)}
      helperText={fieldState.error?.message ?? helperText}
      fullWidth
      slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '-?[0-9]*' } }}
    />
  );
}

NumberField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  min: PropTypes.number,
  max: PropTypes.number,
  helperText: PropTypes.node
};
