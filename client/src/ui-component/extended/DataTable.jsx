// Listado paginado y ordenado en el servidor (DESIGN_SYSTEM, "Listado"). Por debajo de md pasa a
// tarjetas. `columns` y `actions` deben ser estables (constante del módulo o useMemo; regla 13).
import PropTypes from 'prop-types';
import {
  Box,
  Card,
  CardContent,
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
  Typography,
  useMediaQuery
} from '@mui/material';
import { ROWS_PER_PAGE_OPTIONS } from 'utils/constants';
import TableActions from './TableActions';

const cellValue = (column, row) => (column.render ? column.render(row) : (row[column.field] ?? '—'));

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
  emptyAction
}) {
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down('md'));

  const toggleSort = (field) => onSortChange?.({ field, order: sort?.field === field && sort.order === 1 ? -1 : 1 });

  const empty = !loading && rows.length === 0 && (
    <Stack spacing={2} sx={{ py: 6, alignItems: 'center' }}>
      <Typography color="text.secondary">{emptyMessage}</Typography>
      {emptyAction}
    </Stack>
  );

  const pagination = (
    <TablePagination
      component="div"
      count={total}
      page={page}
      rowsPerPage={rowsPerPage}
      rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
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
    return (
      <Box>
        {loading && <LinearProgress sx={{ mb: 1 }} />}
        {empty}
        <Stack spacing={1.5}>
          {rows.map((row) => (
            <Card key={row[rowKey]} variant="outlined">
              <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                <Stack spacing={1}>
                  {columns.map((column) => (
                    <Stack key={column.field} direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary">
                        {column.headerName}
                      </Typography>
                      <Box sx={{ textAlign: 'right' }}>{cellValue(column, row)}</Box>
                    </Stack>
                  ))}
                  {actions && <TableActions actions={actions(row)} row={row} />}
                </Stack>
              </CardContent>
            </Card>
          ))}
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
            <TableRow>
              {columns.map((column) => (
                <TableCell key={column.field} align={column.align} sx={{ width: column.width }}>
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
                <TableCell align="right" sx={{ width: 120 }}>
                  Acciones
                </TableCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row[rowKey]} hover>
                {columns.map((column) => (
                  <TableCell key={column.field} align={column.align}>
                    {cellValue(column, row)}
                  </TableCell>
                ))}
                {actions && (
                  <TableCell align="right">
                    <TableActions actions={actions(row)} row={row} />
                  </TableCell>
                )}
              </TableRow>
            ))}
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
      width: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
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
  emptyAction: PropTypes.node
};
