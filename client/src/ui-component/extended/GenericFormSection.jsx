// Campos de formulario declarados en un arreglo, sobre react-hook-form (FormProvider).
// `fields`: [{ name, label, type: 'text'|'email'|'password'|'textarea'|'select'|'time', rules, options, grid, autoComplete, helperText }].
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Grid, IconButton, InputAdornment, MenuItem, TextField } from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';

function PasswordField(props) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      {...props}
      type={show ? 'text' : 'password'}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton onClick={() => setShow((s) => !s)} edge="end" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                {show ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          )
        }
      }}
    />
  );
}

export default function GenericFormSection({ fields, disabled = false }) {
  const { control } = useFormContext();
  return (
    <Grid container spacing={2}>
      {fields.map((field) => (
        <Grid key={field.name} size={field.grid ?? { xs: 12 }}>
          <Controller
            name={field.name}
            control={control}
            rules={field.rules}
            render={({ field: input, fieldState }) => {
              const common = {
                ...input,
                value: input.value ?? '',
                label: field.label,
                required: Boolean(field.rules?.required),
                error: Boolean(fieldState.error),
                helperText: fieldState.error?.message ?? field.helperText,
                disabled: disabled || field.disabled,
                autoComplete: field.autoComplete,
                fullWidth: true
              };
              if (field.type === 'password') return <PasswordField {...common} />;
              if (field.type === 'select') {
                return (
                  <TextField {...common} select>
                    {(field.options ?? []).map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </TextField>
                );
              }
              if (field.type === 'time') {
                // Hora HH:MM en pasos de 5 minutos (horario de atención, ADR-0019).
                return <TextField {...common} type="time" slotProps={{ htmlInput: { step: 300 }, inputLabel: { shrink: true } }} />;
              }
              return (
                <TextField
                  {...common}
                  type={field.type === 'email' ? 'email' : 'text'}
                  multiline={field.type === 'textarea'}
                  minRows={field.type === 'textarea' ? 3 : undefined}
                />
              );
            }}
          />
        </Grid>
      ))}
    </Grid>
  );
}

GenericFormSection.propTypes = { fields: PropTypes.array.isRequired, disabled: PropTypes.bool };
