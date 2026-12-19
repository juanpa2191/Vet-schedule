// Búsqueda de texto libre fuera de un formulario (encabezado de un listado, filtro rápido). Avisa
// `onSearch` 300 ms después de la última tecla, con el texto recortado; la ✕ lo borra al instante.
import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';

const SEARCH_DELAY_MS = 300;

export default function SearchInput({ value = '', onSearch, placeholder = 'Buscar…', label, sx }) {
  const [text, setText] = useState(value);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const first = useRef(true);

  useEffect(() => setText(value), [value]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const timer = setTimeout(() => onSearchRef.current(text.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <TextField
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder={placeholder}
      label={label}
      sx={sx}
      slotProps={{
        htmlInput: { 'aria-label': label ?? placeholder, type: 'search' },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
          endAdornment: text && (
            <InputAdornment position="end">
              <IconButton
                size="small"
                aria-label="Borrar búsqueda"
                onClick={() => {
                  setText('');
                  onSearchRef.current('');
                }}
              >
                <ClearIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          )
        }
      }}
    />
  );
}

SearchInput.propTypes = {
  value: PropTypes.string,
  onSearch: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  label: PropTypes.string,
  sx: PropTypes.object
};
