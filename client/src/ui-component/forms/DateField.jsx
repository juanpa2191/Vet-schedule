// Fecha sin hora conectada a react-hook-form (DESIGN_SYSTEM, "Formatos"). El formulario guarda
// "AAAA-MM-DD" (o null), que es lo que recibe el servidor. Calendario en español; en el teléfono
// abre el selector táctil a pantalla completa.
import PropTypes from 'prop-types';
import { useController, useFormContext } from 'react-hook-form';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import useDateDraft from 'hooks/useDateDraft';
import { parseDateOnly, toDateOnly } from 'utils/dateValue';

/** Lo que guarda el formulario: "AAAA-MM-DD", null si está vacío o 'invalid' si está a medias. */
const toStored = (date) => (date === null ? null : (toDateOnly(date) ?? 'invalid'));

export default function DateField({
  name,
  label,
  rules,
  minDate,
  maxDate,
  helperText,
  disabled,
  disableFuture,
  disablePast,
  size,
  clearable
}) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({
    name,
    control,
    rules: {
      ...rules,
      validate: {
        // Lo escrito a medias o fuera de rango llega como Date inválida → el campo queda en "invalid".
        complete: (value) => value !== 'invalid' || 'Escribe una fecha válida (dd/mm/aaaa).',
        ...rules?.validate
      }
    }
  });
  const [value, setDraft] = useDateDraft(field.value, toStored, parseDateOnly);

  return (
    <DatePicker
      label={label}
      value={value}
      onChange={(date) => {
        setDraft(date);
        field.onChange(toStored(date));
      }}
      inputRef={field.ref}
      minDate={parseDateOnly(minDate) ?? undefined}
      maxDate={parseDateOnly(maxDate) ?? undefined}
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
          fullWidth: true,
          size
        },
        // Sin requerido se puede vaciar con la X; en una tabla angosta se quita (se borra con el teclado).
        field: { clearable: clearable ?? !rules?.required }
      }}
    />
  );
}

DateField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  minDate: PropTypes.string,
  maxDate: PropTypes.string,
  helperText: PropTypes.node,
  disabled: PropTypes.bool,
  disableFuture: PropTypes.bool,
  disablePast: PropTypes.bool,
  size: PropTypes.oneOf(['small', 'medium']),
  /** Botón para vaciar. Por defecto, solo si no es requerido. */
  clearable: PropTypes.bool
};
