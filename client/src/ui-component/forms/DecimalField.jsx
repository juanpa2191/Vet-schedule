// Base de MoneyField y PercentField (DEC-024): se escribe con el formato local ("1.234,5") y el
// formulario guarda el TEXTO canónico que recibe el servidor ("1234.50"). Al salir del campo se
// muestra formateado; al entrar, editable. Nunca pasa por Number.
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { InputAdornment, TextField } from '@mui/material';
import { decimalInputText, parseDecimalInput, sanitizeDecimalTyping } from 'utils/decimalInput';

const ZERO = /^0(\.0*)?$/;

export default function DecimalField({
  name,
  label,
  rules,
  scale = 2,
  allowNegative = false,
  format,
  invalidMessage,
  startAdornment,
  endAdornment,
  helperText,
  onUserChange,
  ...rest
}) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({
    name,
    control,
    rules: { ...rules, validate: { decimal: (value) => value !== null || invalidMessage, ...rules?.validate } }
  });
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');

  const shown = editing ? typed : format(field.value);

  const handleChange = (event) => {
    const next = sanitizeDecimalTyping(event.target.value);
    setTyped(next);
    const value = parseDecimalInput(next, { scale, allowNegative });
    field.onChange(value);
    // Solo lo que escribe la persona, no un setValue: lo usan los campos enlazados (precio ↔ porcentaje).
    onUserChange?.(value);
  };

  return (
    <TextField
      {...rest}
      name={field.name}
      inputRef={field.ref}
      value={shown}
      onFocus={(event) => {
        setTyped(decimalInputText(field.value));
        setEditing(true);
        // Un 0 propuesto queda seleccionado: lo que se escribe lo reemplaza.
        if (ZERO.test(String(field.value ?? ''))) {
          const input = event.target;
          requestAnimationFrame(() => input.select());
        }
      }}
      onChange={handleChange}
      onBlur={() => {
        setEditing(false);
        field.onBlur();
      }}
      label={label}
      required={Boolean(rules?.required)}
      error={Boolean(fieldState.error)}
      helperText={fieldState.error?.message ?? helperText}
      fullWidth
      slotProps={{
        htmlInput: { inputMode: 'decimal' },
        input: {
          startAdornment: startAdornment && <InputAdornment position="start">{startAdornment}</InputAdornment>,
          endAdornment: endAdornment && <InputAdornment position="end">{endAdornment}</InputAdornment>
        }
      }}
    />
  );
}

DecimalField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  scale: PropTypes.number,
  allowNegative: PropTypes.bool,
  format: PropTypes.func.isRequired,
  invalidMessage: PropTypes.string.isRequired,
  startAdornment: PropTypes.node,
  endAdornment: PropTypes.node,
  helperText: PropTypes.node,
  onUserChange: PropTypes.func
};
