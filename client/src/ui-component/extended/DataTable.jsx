// Listado paginado y ordenado en el servidor (DESIGN_SYSTEM, "Listado"). Por debajo de md pasa a
// tarjetas (móvil primero). En la tarjeta, cada columna cumple un papel según `mobile`:
// - 'title':  encabezado de la tarjeta (por defecto, la primera columna);
// - 'badge':  arriba a la derecha, junto a las acciones (el estado);
// - 'footer': línea pequeña al pie (la última modificación);
// - 'hidden': no se muestra en la tarjeta;
// - 'summary': junto al título, a la derecha (el precio). Si alguna columna es 'summary', la tarjeta
//   muestra solo el título, el resumen y el 'caption', y lo demás (estado, datos, pie y lo que
//   despliega `renderExpanded`) queda en "Ver detalle";
// - 'caption': línea pequeña debajo del título (la fecha, el número);
// - sin valor: dato en una grilla de dos columnas, con su etiqueta arriba.
// En la tarjeta, `renderMobile` reemplaza a `render` si existe. Con `desktop: false`, la columna no
// sale en la tabla (un dato que en la tabla ya va dentro de otra columna).
// Con `signal`, la tarjeta lleva un semáforo: una franja a la izquierda (verde, amarillo o rojo) y, si no
// está en verde, su etiqueta (`utils/signal.js`).
// `columns` y `actions` deben ser estables (constante del módulo o useMemo; regla 13).
// Con `renderExpanded`, cada fila se puede desplegar para ver su detalle (tabla de árbol): en la tabla,
// una flecha al inicio de la fila; en la tarjeta, un botón al pie. El detalle se monta al desplegar y se
// desmonta al plegar, así que puede cargar sus datos al montarse.
import PropTypes from 'prop-types';
import { Fragment, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  IconButton,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Tooltip,
  Typography,
  useMediaQuery
} from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { ROWS_PER_PAGE_OPTIONS } from 'utils/constants';
import FilterRow from './FilterRow';
import TableActions from './TableActions';

const cellValue = (column, row) => (column.render ? column.render(row) : (row[column.field] ?? '—'));
// Las acciones quedan a la vista aunque la tabla sea más ancha que la pantalla.
const ACTIONS_SX = {
  position: 'sticky',
  right: 0,
  zIndex: 1,
  bgcolor: 'background.paper',
  // El sombreado de la fila es translúcido: va encima del fondo opaco que tapa lo que pasa por debajo.
  '.MuiTableRow-hover:hover > &': {
    backgroundImage: (theme) => {
      const { hover } = (theme.vars ?? theme).palette.action;
      return `linear-gradient(${hover}, ${hover})`;
    }
  }
};
// Para el lector de pantalla: la franja de color nunca es el único aviso (DESIGN_SYSTEM).
const VISUALLY_HIDDEN = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap'
};
const mobileValue = (column, row) => (column.renderMobile ? column.renderMobile(row) : cellValue(column, row));

export default function DataTable({
  columns,
  rows,
  rowKey,
  total,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  sort,
  onSortChange,
  loading,
  actions,
  emptyMessage = 'No hay registros.',
  emptyAction,
  renderExpanded,
  expandLabel = 'detalle',
  filterFields,
  filters,
  signal
}) {
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const [expanded, setExpanded] = useState(() => new Set());
  const [detailOpen, setDetailOpen] = useState(() => new Set());
  const toggleDetail = (row) =>
    setDetailOpen((current) => {
      const next = new Set(current);
      if (next.has(row[rowKey])) next.delete(row[rowKey]);
      else next.add(row[rowKey]);
      return next;
    });
  const hasFilterRow = Boolean(filters) && filterFields?.length > 0;
  const tableColumns = columns.filter((c) => c.desktop !== false);
  const isExpanded = (row) => expanded.has(row[rowKey]);
  const toggleExpanded = (row) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(row[rowKey])) next.delete(row[rowKey]);
      else next.add(row[rowKey]);
      return next;
    });
  const labelOf = (row) => (typeof expandLabel === 'function' ? expandLabel(row) : expandLabel);

  const toggleSort = (field) => onSortChange?.({ field, order: sort?.field === field && sort.order === 1 ? -1 : 1 });

  const empty = !loading && rows.length === 0 && (
    <Stack spacing={2} sx={{ py: 6, alignItems: 'center' }}>
      <Typography color="text.secondary">{emptyMessage}</Typography>
      {emptyAction}
    </Stack>
  );

  const pagination = (
    <TablePagination
      sx={{
        // En móvil: sin "Filas por página" y con la barra centrada, para que las flechas no se corten.
        '& .MuiTablePagination-toolbar': { px: { xs: 0, sm: 2 }, justifyContent: { xs: 'center', sm: 'flex-end' } },
        '& .MuiTablePagination-spacer': { display: { xs: 'none', sm: 'block' } }
      }}
      component="div"
      count={total}
      page={page}
      rowsPerPage={rowsPerPage}
      rowsPerPageOptions={isMobile ? [] : ROWS_PER_PAGE_OPTIONS}
      onPageChange={(_e, next) => onPageChange(next)}
      onRowsPerPageChange={(e) => onRowsPerPageChange(Number(e.target.value))}
      labelRowsPerPage="Filas por página"
      labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
      getItemAriaLabel={(type) =>
        ({ first: 'Primera página', last: 'Última página', next: 'Página siguiente', previous: 'Página anterior' })[type]
      }
    />
  );

  if (isMobile) {
    const titleColumn = columns.find((c) => c.mobile === 'title') ?? columns.find((c) => !c.mobile);
    const badges = columns.filter((c) => c.mobile === 'badge');
    const footers = columns.filter((c) => c.mobile === 'footer');
    const summaries = columns.filter((c) => c.mobile === 'summary');
    const captions = columns.filter((c) => c.mobile === 'caption');
    const fields = columns.filter((c) => c !== titleColumn && !c.mobile);
    const compact = summaries.length > 0;
    // Una tarjeta de solo título y resumen no tiene nada más que mostrar en "Ver detalle".
    const hasDetails = fields.length + badges.length + footers.length > 0;
    // En una tarjeta compacta con detalle, lo desplegable va dentro de "Ver detalle": un solo botón.
    const expandedInDetail = compact && hasDetails;
    // En la tarjeta, un dato vacío sin render propio no ocupa lugar ("Descripción —").
    const hasValue = (column, row) =>
      Boolean(column.render) || (row[column.field] !== null && row[column.field] !== undefined && row[column.field] !== '');
    const badgeBox = (column, row) => (
      <Box key={column.field} sx={{ flexShrink: 0 }}>
        {mobileValue(column, row)}
      </Box>
    );
    // Datos y pie de la tarjeta: a la vista, o dentro de "Ver detalle" si la tarjeta es compacta.
    const details = (row) => (
      <>
        {fields.some((column) => hasValue(column, row)) && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 2, rowGap: 1.5, mt: 1.5 }}>
            {fields
              .filter((column) => hasValue(column, row))
              .map((column) => (
                <Box key={column.field} sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {column.headerName}
                  </Typography>
                  <Box sx={{ typography: 'body2', overflowWrap: 'anywhere', '& > *': { justifyContent: 'flex-start !important' } }}>
                    {mobileValue(column, row)}
                  </Box>
                </Box>
              ))}
          </Box>
        )}
        {footers.map((column) => (
          <Box
            key={column.field}
            sx={{ mt: 1.5, pt: 1, borderTop: 1, borderColor: 'divider', typography: 'caption', color: 'text.secondary' }}
          >
            {mobileValue(column, row)}
          </Box>
        ))}
      </>
    );
    return (
      <Box>
        {loading && <LinearProgress sx={{ mb: 1 }} />}
        {empty}
        <Stack spacing={1.5}>
          {rows.map((row) => {
            const light = signal?.(row);
            return (
              <Card
                key={row[rowKey]}
                variant="outlined"
                sx={light ? { borderLeftWidth: 6, borderLeftStyle: 'solid', borderLeftColor: `signal.${light.color}` } : undefined}
              >
                <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <Box sx={{ flex: 1, minWidth: 0, typography: 'subtitle1', overflowWrap: 'anywhere' }}>
                      {mobileValue(titleColumn, row)}
                      {captions.map((column) => (
                        <Typography key={column.field} variant="body2" color="text.secondary" component="div">
                          {mobileValue(column, row)}
                        </Typography>
                      ))}
                      {light?.show && <Chip size="small" color={light.color} variant="outlined" label={light.label} sx={{ mt: 0.5 }} />}
                      {light && !light.show && (
                        <Box component="span" sx={VISUALLY_HIDDEN}>
                          {light.label}
                        </Box>
                      )}
                    </Box>
                    {summaries.map((column) => (
                      <Box key={column.field} sx={{ flexShrink: 0, typography: 'subtitle1', fontWeight: 600, textAlign: 'right' }}>
                        {mobileValue(column, row)}
                      </Box>
                    ))}
                    {!compact && badges.map((column) => badgeBox(column, row))}
                    {actions && (
                      <Box sx={{ flexShrink: 0, mt: -0.5, mr: -1 }}>
                        <TableActions actions={actions(row)} row={row} menu />
                      </Box>
                    )}
                  </Stack>
                  {compact && hasDetails && (
                    <>
                      <Button
                        fullWidth
                        size="small"
                        color="inherit"
                        aria-expanded={detailOpen.has(row[rowKey])}
                        endIcon={detailOpen.has(row[rowKey]) ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                        onClick={() => toggleDetail(row)}
                        sx={{ mt: 1, minHeight: 44, color: 'text.secondary' }}
                      >
                        {detailOpen.has(row[rowKey]) ? 'Ocultar detalle' : 'Ver detalle'}
                      </Button>
                      <Collapse in={detailOpen.has(row[rowKey])} unmountOnExit>
                        {badges.length > 0 && !(light?.show && light.complete) && (
                          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                            {badges.map((column) => badgeBox(column, row))}
                          </Stack>
                        )}
                        {details(row)}
                        {renderExpanded && <Box sx={{ pt: 1.5 }}>{renderExpanded(row)}</Box>}
                      </Collapse>
                    </>
                  )}
                  {!compact && details(row)}
                  {renderExpanded && !expandedInDetail && (
                    <>
                      <Button
                        fullWidth
                        size="small"
                        aria-expanded={isExpanded(row)}
                        endIcon={isExpanded(row) ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                        onClick={() => toggleExpanded(row)}
                        sx={{ mt: 1, minHeight: 44 }}
                      >
                        {isExpanded(row) ? `Ocultar ${labelOf(row)}` : `Ver ${labelOf(row)}`}
                      </Button>
                      <Collapse in={isExpanded(row)} unmountOnExit>
                        <Box sx={{ pt: 1 }}>{renderExpanded(row)}</Box>
                      </Collapse>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Stack>
        {pagination}
      </Box>
    );
  }

  return (
    <Box>
      <TableContainer sx={{ position: 'relative' }}>
        {loading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0 }} />}
        <Table>
          <TableHead>
            {/* Con filtros, los títulos y sus campos se leen como un solo encabezado. */}
            <TableRow sx={hasFilterRow ? { '& > th': { borderBottom: 0, pb: 0.5 } } : undefined}>
              {renderExpanded && <TableCell padding="none" sx={{ width: 40, pl: 1 }} aria-label="Desplegar" />}
              {tableColumns.map((column, index) => (
                <TableCell
                  key={column.field}
                  align={column.align}
                  sx={{ width: column.width, ...(renderExpanded && index === 0 ? { pl: 0 } : {}) }}
                >
                  {column.sortable ? (
                    <TableSortLabel
                      active={sort?.field === column.field}
                      direction={sort?.field === column.field && sort.order === -1 ? 'desc' : 'asc'}
                      onClick={() => toggleSort(column.field)}
                    >
                      {column.headerName}
                    </TableSortLabel>
                  ) : (
                    column.headerName
                  )}
                </TableCell>
              ))}
              {actions && (
                <TableCell align="right" sx={{ width: '1%', whiteSpace: 'nowrap', ...ACTIONS_SX }}>
                  Acciones
                </TableCell>
              )}
            </TableRow>
            {hasFilterRow && (
              <FilterRow
                columns={tableColumns}
                fields={filterFields}
                filters={filters}
                leading={Boolean(renderExpanded)}
                trailing={Boolean(actions)}
                trailingSx={ACTIONS_SX}
              />
            )}
          </TableHead>
          <TableBody>
            {rows.map((row) => {
              const open = renderExpanded && isExpanded(row);
              const label = renderExpanded && `${open ? 'Ocultar' : 'Ver'} ${labelOf(row)}`;
              return (
                <Fragment key={row[rowKey]}>
                  <TableRow hover sx={open ? { '& > td': { borderBottom: 0 } } : undefined}>
                    {renderExpanded && (
                      <TableCell padding="none" sx={{ pl: 1 }}>
                        <Tooltip title={label}>
                          <IconButton
                            size="small"
                            sx={{ p: 0.5 }}
                            aria-label={label}
                            aria-expanded={open}
                            onClick={() => toggleExpanded(row)}
                          >
                            {open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    )}
                    {tableColumns.map((column, index) => (
                      // La flecha ya deja el margen izquierdo de la primera columna.
                      <TableCell key={column.field} align={column.align} sx={renderExpanded && index === 0 ? { pl: 0 } : undefined}>
                        {cellValue(column, row)}
                      </TableCell>
                    ))}
                    {actions && (
                      <TableCell align="right" sx={ACTIONS_SX}>
                        <TableActions actions={actions(row)} row={row} />
                      </TableCell>
                    )}
                  </TableRow>
                  {renderExpanded && (
                    <TableRow>
                      <TableCell colSpan={tableColumns.length + 1 + (actions ? 1 : 0)} sx={{ py: 0, ...(open ? {} : { borderBottom: 0 }) }}>
                        <Collapse in={open} unmountOnExit>
                          <Box sx={{ pb: 2, pl: 6 }}>{renderExpanded(row)}</Box>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {empty}
      {pagination}
    </Box>
  );
}

DataTable.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      field: PropTypes.string.isRequired,
      headerName: PropTypes.string.isRequired,
      render: PropTypes.func,
      sortable: PropTypes.bool,
      align: PropTypes.oneOf(['left', 'right', 'center']),
      width: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      mobile: PropTypes.oneOf(['title', 'badge', 'footer', 'hidden', 'summary', 'caption']),
      renderMobile: PropTypes.func,
      desktop: PropTypes.bool
    })
  ).isRequired,
  rows: PropTypes.array.isRequired,
  rowKey: PropTypes.string.isRequired,
  total: PropTypes.number.isRequired,
  page: PropTypes.number.isRequired,
  rowsPerPage: PropTypes.number.isRequired,
  onPageChange: PropTypes.func.isRequired,
  onRowsPerPageChange: PropTypes.func.isRequired,
  sort: PropTypes.shape({ field: PropTypes.string, order: PropTypes.number }),
  onSortChange: PropTypes.func,
  loading: PropTypes.bool,
  actions: PropTypes.func,
  emptyMessage: PropTypes.node,
  emptyAction: PropTypes.node,
  /** Filtros de la fila del encabezado (FilterRow, DEC-051): los campos con su `column` y el estado de useListFilters. */
  filterFields: PropTypes.array,
  filters: PropTypes.object,
  /** Semáforo de la tarjeta del teléfono (`row => { color, label, show }`, utils/signal.js). */
  signal: PropTypes.func,
  /** Detalle desplegable de la fila (`row => nodo`); se monta al desplegar. */
  renderExpanded: PropTypes.func,
  /** Qué se despliega, para "Ver …" / "Ocultar …" (texto o `row => texto`). */
  expandLabel: PropTypes.oneOfType([PropTypes.string, PropTypes.func])
};
