// Cada cuánto se repite algo, en meses, conectado a react-hook-form: los plazos comunes en un desplegable y
// "Otro" para escribir los meses. El formulario guarda el número de meses como texto, o '' (vacío).
import PropTypes from 'prop-types';
import { useRef, useState } from 'react';
import { useController } from 'react-hook-form';
import { InputAdornment, MenuItem, Stack, TextField } from '@mui/material';

const PRESETS = [
  { value: '3', label: 'Cada 3 meses' },
  { value: '6', label: 'Cada 6 meses' },
  { value: '12', label: 'Cada año' },
  { value: '24', label: 'Cada 2 años' }
];
const OTHER = 'other';
const MAX_MONTHS = 120;

export default function IntervalField({ name, label, emptyLabel, required = false, helperText }) {
  const { field, fieldState } = useController({
    name,
    rules: {
      required: required && 'Elige cada cuánto.',
      validate: (value) =>
        value === '' ||
        (/^\d{1,3}$/.test(String(value)) && Number(value) >= 1 && Number(value) <= MAX_MONTHS) ||
        `De 1 a ${MAX_MONTHS} meses.`
    }
  });
  const value = String(field.value ?? '');
  const isPreset = PRESETS.some((p) => p.value === value);
  const [writing, setWriting] = useState(false);
  const monthsInput = useRef(null);
  const custom = writing || (value !== '' && !isPreset);
  const message = fieldState.error?.message;

  return (
    <Stack direction="row" spacing={1}>
      <TextField
        select
        fullWidth
        required={required}
        label={label}
        value={custom ? OTHER : value}
        onChange={(e) => {
          const next = e.target.value;
          setWriting(next === OTHER);
          // "Otro" parte del plazo que había, listo para reemplazarlo.
          if (next !== OTHER) field.onChange(next);
        }}
        onBlur={field.onBlur}
        inputRef={custom ? undefined : field.ref}
        error={!custom && Boolean(message)}
        helperText={(!custom && message) || helperText}
        slotProps={{
          // Al cerrarse el menú, MUI devuelve el foco al desplegable: con "Otro" pasa al campo de los meses.
          select: {
            displayEmpty: Boolean(emptyLabel),
            MenuProps: { slotProps: { transition: { onExited: () => monthsInput.current?.select() } } }
          },
          inputLabel: emptyLabel ? { shrink: true } : undefined
        }}
      >
        {emptyLabel && <MenuItem value="">{emptyLabel}</MenuItem>}
        {PRESETS.map((p) => (
          <MenuItem key={p.value} value={p.value}>
            {p.label}
          </MenuItem>
        ))}
        <MenuItem value={OTHER}>Otro…</MenuItem>
      </TextField>
      {custom && (
        <TextField
          label="Cada"
          required
          value={value}
          onChange={(e) => {
            // Al borrar todo para escribir otro plazo, este campo sigue a la vista.
            setWriting(true);
            field.onChange(e.target.value.replace(/\D/g, '').slice(0, 3));
          }}
          onBlur={field.onBlur}
          inputRef={(node) => {
            monthsInput.current = node;
            field.ref(node);
          }}
          error={Boolean(message)}
          helperText={message}
          sx={{ width: 170, flexShrink: 0 }}
          slotProps={{
            htmlInput: { inputMode: 'numeric' },
            input: { endAdornment: <InputAdornment position="end">meses</InputAdornment> }
          }}
        />
      )}
    </Stack>
  );
}

IntervalField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  /** Con texto, se puede dejar vacío: "No se repite". */
  emptyLabel: PropTypes.string,
  required: PropTypes.bool,
  helperText: PropTypes.node
};
