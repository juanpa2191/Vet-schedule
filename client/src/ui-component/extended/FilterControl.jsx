// Un campo de filtro (DEC-051), el mismo en el encabezado de la tabla (`compact`: pequeño y con la etiqueta
// como texto de ayuda) y en el panel del teléfono (tamaño normal, con etiqueta).
// `field`: { key, label, short?, type: 'text' | 'amount' | 'select' | 'date', options?, resets? }.
// - `short`: texto corto para el encabezado, si la etiqueta no cabe en su columna;
// - 'select': con buscador, sin tildes ni mayúsculas;
// - 'amount': un importe como se ve ("18.600"); encuentra los que empiezan por lo escrito;
// - `resets`: claves que se limpian al cambiar este campo (el municipio al cambiar el departamento, DEC-050).
import PropTypes from 'prop-types';
import { useMemo } from 'react';
import { Autocomplete, TextField } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import useDateDraft from 'hooks/useDateDraft';
import { parseDateOnly, toDateOnly } from 'utils/dateValue';
import { includesText } from 'utils/text';

// Una fecha escrita a medias no filtra hasta completarse (y no se borra mientras se escribe).
const toStored = (date) => toDateOnly(date) ?? '';

const NO_OPTIONS = [];

const COMPACT_INPUT = { '& .MuiInputBase-root': { fontSize: 13 }, '& .MuiInputLabel-root': { fontSize: 13 } };
// En el panel, todos los campos con el alto táctil.
const SHEET_INPUT = {
  '& .MuiInputBase-root, & .MuiPickersInputBase-root': { minHeight: 44 },
  '& .MuiInputLabel-root:not(.MuiInputLabel-shrink)': { transform: 'translate(14px, 11px)' }
};
// Con un valor elegido, un solo botón (quitarlo): el nombre cabe en la columna.
const COMPACT_SELECT = {
  '& .MuiAutocomplete-inputRoot.MuiInputBase-root': { pl: 0.75, pr: '26px' },
  '& .MuiAutocomplete-endAdornment': { right: '2px !important' }
};
const COMPACT_SELECTED = { ...COMPACT_SELECT, '& .MuiAutocomplete-clearIndicator': { visibility: 'visible' } };
// La lista se abre al ancho de sus opciones: en una columna angosta no se cortan.
const COMPACT_POPPER = { placement: 'bottom-start', style: { width: 'max-content', minWidth: 200, maxWidth: 380 } };

const fieldProps = PropTypes.shape({
  key: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  short: PropTypes.string,
  type: PropTypes.oneOf(['text', 'amount', 'select', 'date']).isRequired,
  options: PropTypes.array,
  resets: PropTypes.arrayOf(PropTypes.string)
});
const PROP_TYPES = { field: fieldProps.isRequired, filters: PropTypes.object.isRequired, compact: PropTypes.bool };

function FilterDate({ field, filters, compact }) {
  const [value, setDraft] = useDateDraft(filters.values[field.key], toStored, parseDateOnly);
  return (
    <DatePicker
      label={compact ? (field.short ?? field.label) : field.label}
      value={value}
      onChange={(date) => {
        setDraft(date);
        filters.setValue(field.key, toStored(date));
      }}
      slotProps={{
        textField: { fullWidth: true, size: 'small', sx: compact ? COMPACT_INPUT : SHEET_INPUT },
        field: { clearable: true }
      }}
    />
  );
}

FilterDate.propTypes = PROP_TYPES;

function FilterSelect({ field, filters, compact }) {
  const value = filters.values[field.key] ?? '';
  const options = field.options ?? NO_OPTIONS;
  const selected = useMemo(() => {
    if (value === '') return null;
    return options.find((option) => String(option.value) === String(value)) ?? { value, label: '…' };
  }, [options, value]);
  const selectSx = selected ? COMPACT_SELECTED : COMPACT_SELECT;
  return (
    <Autocomplete
      options={options}
      value={selected}
      onChange={(_event, next) => {
        filters.setValue(field.key, next?.value ?? '');
        (field.resets ?? []).forEach((key) => filters.setValue(key, ''));
      }}
      isOptionEqualToValue={(option, current) => String(option.value) === String(current.value)}
      filterOptions={(all, state) => all.filter((option) => includesText(option.label, state.inputValue))}
      getOptionLabel={(option) => option.name ?? option.label}
      renderOption={({ key, ...props }, option) => (
        <li key={option.value ?? key} {...props}>
          {option.label}
        </li>
      )}
      forcePopupIcon={compact && selected ? false : 'auto'}
      size="small"
      sx={compact ? selectSx : undefined}
      fullWidth
      noOptionsText="Sin resultados"
      openText="Abrir"
      closeText="Cerrar"
      clearText="Quitar filtro"
      slotProps={compact ? { popper: COMPACT_POPPER } : undefined}
      renderInput={({ InputProps, inputProps, InputLabelProps, ...params }) => (
        <TextField
          {...params}
          label={compact ? undefined : field.label}
          placeholder={compact ? (field.short ?? field.label) : 'Todos'}
          sx={compact ? COMPACT_INPUT : SHEET_INPUT}
          slotProps={{
            input: InputProps,
            inputLabel: InputLabelProps,
            htmlInput: { ...inputProps, 'aria-label': `Filtrar por ${field.label}`, title: selected?.label, size: compact ? 1 : undefined }
          }}
        />
      )}
    />
  );
}

FilterSelect.propTypes = PROP_TYPES;

function FilterText({ field, filters, compact }) {
  const isAmount = field.type === 'amount';
  return (
    <TextField
      value={filters.values[field.key] ?? ''}
      onChange={(e) => filters.setValue(field.key, isAmount ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value)}
      label={compact ? undefined : field.label}
      placeholder={compact ? (field.short ?? field.label) : undefined}
      helperText={!compact && isAmount ? 'Encuentra los que empiezan por lo que escribas.' : undefined}
      size="small"
      fullWidth
      sx={compact ? COMPACT_INPUT : SHEET_INPUT}
      slotProps={{
        htmlInput: {
          'aria-label': `Filtrar por ${field.label}`,
          inputMode: isAmount ? 'decimal' : undefined,
          // Sin el ancho propio del campo (20 letras): la columna decide.
          size: compact ? 1 : undefined
        }
      }}
    />
  );
}

FilterText.propTypes = PROP_TYPES;

const CONTROLS = { text: FilterText, amount: FilterText, select: FilterSelect, date: FilterDate };

export default function FilterControl(props) {
  const Control = CONTROLS[props.field.type];
  return <Control {...props} />;
}

FilterControl.propTypes = PROP_TYPES;
