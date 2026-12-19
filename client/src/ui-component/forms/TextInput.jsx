// Caja de texto conectada a react-hook-form (va dentro de un FormProvider). Tipos: texto, correo,
// contraseña (con botón para mostrarla) y área de texto. `maxLength` limita y muestra el contador.
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';

export default function TextInput({ name, label, rules, type = 'text', maxLength, helperText, minRows = 3, slotProps, ...rest }) {
  const { control } = useFormContext();
  const lengthRule = maxLength ? { maxLength: { value: maxLength, message: `Máximo ${maxLength} caracteres.` } } : {};
  const { field, fieldState } = useController({ name, control, rules: { ...lengthRule, ...rules } });
  const [showPassword, setShowPassword] = useState(false);

  const value = field.value ?? '';
  const counter = maxLength ? `${String(value).length}/${maxLength}` : null;
  const help = fieldState.error?.message ?? helperText;

  const passwordToggle = type === 'password' && (
    <InputAdornment position="end">
      <IconButton
        onClick={() => setShowPassword((shown) => !shown)}
        edge="end"
        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      >
        {showPassword ? <VisibilityOff /> : <Visibility />}
      </IconButton>
    </InputAdornment>
  );

  let inputType = 'text';
  if (type === 'email') inputType = 'email';
  if (type === 'password') inputType = showPassword ? 'text' : 'password';

  return (
    <TextField
      {...rest}
      name={field.name}
      inputRef={field.ref}
      value={value}
      onChange={field.onChange}
      onBlur={field.onBlur}
      label={label}
      type={inputType}
      required={Boolean(rules?.required)}
      error={Boolean(fieldState.error)}
      helperText={help || counter ? [help, counter].filter(Boolean).join(' · ') : undefined}
      multiline={type === 'textarea'}
      minRows={type === 'textarea' ? minRows : undefined}
      fullWidth
      slotProps={{
        ...slotProps,
        htmlInput: { maxLength, ...slotProps?.htmlInput },
        input: { ...(passwordToggle ? { endAdornment: passwordToggle } : {}), ...slotProps?.input }
      }}
    />
  );
}

TextInput.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  type: PropTypes.oneOf(['text', 'email', 'password', 'textarea']),
  maxLength: PropTypes.number,
  helperText: PropTypes.node,
  minRows: PropTypes.number,
  slotProps: PropTypes.object
};
