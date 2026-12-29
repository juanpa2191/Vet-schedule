// Interruptor de activado/desactivado conectado a react-hook-form. La etiqueta dice qué se activa
// ("Enviar avisos por correo"), nunca solo "Activo".
import PropTypes from 'prop-types';
import { useController, useFormContext } from 'react-hook-form';
import { FormControl, FormControlLabel, FormHelperText, Switch } from '@mui/material';

export default function SwitchField({ name, label, rules, helperText, disabled }) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name, control, rules });
  return (
    <FormControl error={Boolean(fieldState.error)} disabled={disabled}>
      <FormControlLabel
        label={label}
        control={
          <Switch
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

SwitchField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node.isRequired,
  rules: PropTypes.object,
  helperText: PropTypes.node,
  disabled: PropTypes.bool
};
