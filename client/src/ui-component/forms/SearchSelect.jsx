// Selector con buscador (DESIGN_SYSTEM: siempre con buscador; filtra sin tildes ni mayúsculas),
// conectado a react-hook-form. El formulario guarda el `value` de la opción (o una lista si es
// `multiple`), nunca el objeto. Con `loadOptions(texto)` busca en el servidor (listas grandes).
// `onValueChange(valor)` avisa después de guardar la elección, para ajustar otros campos.
// `onQueryChange(texto)` dice lo que se lleva escrito en el buscador ('' al elegir o salir), para crear lo que falta (DEC-052).
import PropTypes from 'prop-types';
import { useEffect, useMemo, useState } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { Autocomplete, CircularProgress, TextField } from '@mui/material';
import { includesText } from 'utils/text';

const SEARCH_DELAY_MS = 300;

export default function SearchSelect({
  name,
  label,
  rules,
  options = [],
  loadOptions,
  multiple = false,
  helperText,
  placeholder,
  disabled,
  noOptionsText = 'Sin resultados',
  size,
  onValueChange,
  onQueryChange
}) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name, control, rules });
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState([]);
  const [loading, setLoading] = useState(false);
  // Opciones ya elegidas que una búsqueda remota posterior ya no trae: se conservan para mostrarlas.
  const [known, setKnown] = useState({});

  useEffect(() => {
    if (!loadOptions) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      loadOptions(query)
        .then((found) => active && setRemote(found))
        .catch(() => active && setRemote([]))
        .finally(() => active && setLoading(false));
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadOptions, query]);

  const available = loadOptions ? remote : options;
  const byValue = useMemo(() => {
    const map = new Map(Object.entries(known));
    for (const option of available) map.set(String(option.value), option);
    return map;
  }, [available, known]);

  // Memorizado: Autocomplete borra lo que se va escribiendo si `value` cambia de referencia, y una
  // lista nueva en cada render (`multiple`) la cambiaría con cada letra.
  const selected = useMemo(() => {
    const toOption = (value) => byValue.get(String(value)) ?? null;
    if (multiple) return (field.value ?? []).map(toOption).filter(Boolean);
    return field.value === null || field.value === undefined || field.value === '' ? null : toOption(field.value);
  }, [byValue, field.value, multiple]);

  const handleChange = (_event, next) => {
    const chosen = multiple ? next : [next].filter(Boolean);
    setKnown((current) => ({ ...current, ...Object.fromEntries(chosen.map((option) => [String(option.value), option])) }));
    const value = multiple ? next.map((option) => option.value) : (next?.value ?? null);
    field.onChange(value);
    onValueChange?.(value);
  };

  return (
    <Autocomplete
      multiple={multiple}
      disableCloseOnSelect={multiple}
      options={available}
      value={selected}
      onChange={handleChange}
      onBlur={field.onBlur}
      onInputChange={(_event, text, reason) => {
        const typing = reason === 'input';
        if (typing) setQuery(text);
        onQueryChange?.(typing ? text : '');
      }}
      getOptionLabel={(option) => option?.label ?? ''}
      isOptionEqualToValue={(option, value) => String(option.value) === String(value.value)}
      filterOptions={loadOptions ? (all) => all : (all, state) => all.filter((option) => includesText(option.label, state.inputValue))}
      loading={loading}
      disabled={disabled}
      noOptionsText={noOptionsText}
      loadingText="Buscando…"
      openText="Abrir"
      closeText="Cerrar"
      clearText="Borrar"
      fullWidth
      size={size}
      renderInput={({ InputProps, inputProps, InputLabelProps, ...params }) => (
        // Autocomplete entrega InputProps (con la ref que ancla la lista desplegable) e inputProps:
        // se pasan completos a slotProps; reemplazarlos deja la lista sin ancla y no se abre.
        <TextField
          {...params}
          name={field.name}
          inputRef={field.ref}
          label={label}
          placeholder={placeholder}
          required={Boolean(rules?.required)}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? helperText}
          slotProps={{
            inputLabel: InputLabelProps,
            htmlInput: inputProps,
            input: {
              ...InputProps,
              endAdornment: (
                <>
                  {loading && <CircularProgress color="inherit" size={18} aria-label="Buscando" />}
                  {InputProps.endAdornment}
                </>
              )
            }
          }}
        />
      )}
    />
  );
}

SearchSelect.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  options: PropTypes.arrayOf(
    PropTypes.shape({ value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), label: PropTypes.string })
  ),
  loadOptions: PropTypes.func,
  multiple: PropTypes.bool,
  helperText: PropTypes.node,
  placeholder: PropTypes.string,
  disabled: PropTypes.bool,
  noOptionsText: PropTypes.string,
  size: PropTypes.oneOf(['small', 'medium']),
  onValueChange: PropTypes.func,
  onQueryChange: PropTypes.func
};
