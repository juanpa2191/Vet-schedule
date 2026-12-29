// Casilla de sí/no conectada a react-hook-form. Para activar o desactivar una opción con efecto
// inmediato se usa SwitchField; la casilla es para aceptar o marcar algo dentro de un formulario.
import PropTypes from 'prop-types';
import { useController, useFormContext } from 'react-hook-form';
import { Checkbox, FormControl, FormControlLabel, FormHelperText } from '@mui/material';

export default function CheckboxField({ name, label, rules, helperText, disabled }) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name, control, rules });
  return (
    <FormControl error={Boolean(fieldState.error)} disabled={disabled}>
      <FormControlLabel
        label={label}
        control={
          <Checkbox
            name={field.name}
            inputRef={field.ref}
            checked={Boolean(field.value)}
            onChange={(e) => field.onChange(e.target.checked)}
            onBlur={field.onBlur}
          />
        }
      />
      {(fieldState.error || helperText) && <FormHelperText>{fieldState.error?.message ?? helperText}</FormHelperText>}
    </FormControl>
  );
}

CheckboxField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node.isRequired,
  rules: PropTypes.object,
  helperText: PropTypes.node,
  disabled: PropTypes.bool
};
