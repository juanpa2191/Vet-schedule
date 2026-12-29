// Fila de filtros del encabezado de una tabla (DEC-051), debajo de los títulos: cada filtro va en su
// columna (`column` del campo; sin una columna visible, en la primera; `full`: ocupa todo el
// ancho de la columna). "Limpiar" va sobre las acciones; sin ellas, al final de la última columna.
import PropTypes from 'prop-types';
import { Box, IconButton, TableCell, TableRow, Tooltip } from '@mui/material';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import FilterControl from './FilterControl';

// Ancho mínimo de cada control: dos filtros de una columna van uno al lado del otro solo si caben.
const MIN_WIDTH = { text: 76, amount: 76, select: 128, date: 146 };
// Las fechas no se estiran: su campo es siempre igual de largo.
const MAX_WIDTH = { date: 160 };

export default function FilterRow({ columns, fields, filters, leading = false, trailing = false, trailingSx }) {
  const visible = new Set(columns.map((column) => column.field));
  const columnOf = (field) => (visible.has(field.column) ? field.column : columns[0].field);
  const cellSx = { verticalAlign: 'top', px: 0.5, pt: 0.5, pb: 1 };
  const clearButton = (
    <Tooltip title="Limpiar filtros">
      <span>
        <IconButton size="small" onClick={filters.clear} disabled={filters.activeCount === 0} aria-label="Limpiar filtros">
          <FilterAltOffIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
  return (
    <TableRow>
      {leading && <TableCell component="td" padding="none" />}
      {columns.map((column, index) => {
        const withClear = !trailing && index === columns.length - 1;
        const own = fields.filter((field) => columnOf(field) === column.field);
        return (
          <TableCell key={column.field} component="td" sx={cellSx}>
            {(own.length > 0 || withClear) && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                {own.map((field) => (
                  <Box
                    key={field.key}
                    sx={{
                      flex: field.full ? '1 1 100%' : `1 1 ${MIN_WIDTH[field.type]}px`,
                      minWidth: MIN_WIDTH[field.type],
                      maxWidth: MAX_WIDTH[field.type]
                    }}
                  >
                    <FilterControl field={field} filters={filters} compact />
                  </Box>
                ))}
                {withClear && <Box sx={{ ml: 'auto' }}>{clearButton}</Box>}
              </Box>
            )}
          </TableCell>
        );
      })}
      {trailing && (
        <TableCell component="td" align="right" sx={{ ...cellSx, ...trailingSx }}>
          {clearButton}
        </TableCell>
      )}
    </TableRow>
  );
}

FilterRow.propTypes = {
  columns: PropTypes.array.isRequired,
  fields: PropTypes.array.isRequired,
  filters: PropTypes.object.isRequired,
  /** La tabla empieza con la columna de desplegar. */
  leading: PropTypes.bool,
  /** La tabla termina con la columna de acciones. */
  trailing: PropTypes.bool,
  trailingSx: PropTypes.object
};
