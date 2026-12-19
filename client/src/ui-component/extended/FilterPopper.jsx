// Un campo por filtro, con "Limpiar". `fields`: [{ key, label, type: 'text' | 'select' | 'dateRange', options? }].
// 'dateRange' usa dos claves, `${key}From` y `${key}To` ("AAAA-MM-DD"): el servidor las aplica con
// dateRangeFilter. En el teléfono el panel ocupa el ancho de la pantalla.
import PropTypes from 'prop-types';
import { Button, ClickAwayListener, MenuItem, Paper, Popper, Stack, TextField, Typography } from '@mui/material';
import DateRangeField from 'ui-component/forms/DateRangeField';

function FilterInput({ field, filters }) {
  if (field.type === 'dateRange') {
    return (
      <Stack spacing={1}>
        <Typography variant="subtitle2">{field.label}</Typography>
        <DateRangeField
          value={{ from: filters.values[`${field.key}From`], to: filters.values[`${field.key}To`] }}
          onChange={({ from, to }) => {
            filters.setValue(`${field.key}From`, from);
            filters.setValue(`${field.key}To`, to);
          }}
        />
      </Stack>
    );
  }
  return (
    <TextField
      label={field.label}
      select={field.type === 'select'}
      value={filters.values[field.key] ?? ''}
      onChange={(e) => filters.setValue(field.key, e.target.value)}
    >
      {field.type === 'select' && [
        <MenuItem key="" value="">
          Todos
        </MenuItem>,
        ...(field.options ?? []).map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))
      ]}
    </TextField>
  );
}

FilterInput.propTypes = { field: PropTypes.object.isRequired, filters: PropTypes.object.isRequired };

export default function FilterPopper({ anchorEl, onClose, fields, filters }) {
  return (
    <Popper open={Boolean(anchorEl)} anchorEl={anchorEl} placement="bottom-start" sx={{ zIndex: (theme) => theme.zIndex.modal }}>
      <ClickAwayListener onClickAway={onClose}>
        <Paper sx={{ p: 2, mt: 1, width: { xs: 'calc(100vw - 32px)', sm: 360 }, boxShadow: 8 }} role="dialog" aria-label="Filtros">
          <Typography variant="h6" sx={{ mb: 2 }}>
            Filtros
          </Typography>
          <Stack spacing={2}>
            {fields.map((field) => (
              <FilterInput key={field.key} field={field} filters={filters} />
            ))}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 2 }}>
            <Button color="inherit" onClick={filters.clear}>
              Limpiar
            </Button>
            <Button variant="contained" onClick={onClose}>
              Cerrar
            </Button>
          </Stack>
        </Paper>
      </ClickAwayListener>
    </Popper>
  );
}

FilterPopper.propTypes = {
  anchorEl: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  fields: PropTypes.array.isRequired,
  filters: PropTypes.object.isRequired
};
