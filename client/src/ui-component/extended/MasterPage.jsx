// Pantalla de catálogo declarada (DEC-021): listado paginado en el servidor, filtros, pestañas por
// estado con conteo, acciones por fila según permiso y el diálogo de crear y editar. Después de cada
// escritura recarga la página actual, para que los conteos sigan exactos.
// Las columnas de estado y última modificación las agrega MasterPage. `permissions` es la ruta del
// catálogo de permisos ('admin.species'); `filterFields` acepta `loadOptions()` para un 'select'.
// Extensiones (DEC-021): `dialog`, un diálogo propio con la misma ref (newItem / editItem) y
// `onSaved`, para un registro que no es catálogo pero comparte el listado; `extraActions(row, reload)`,
// acciones de la fila antes de las estándar (ver ficha, consentimiento…); `signal`, semáforo propio de la
// tarjeta del teléfono (DEC-053); `exportRequest` y `exportFileName`, botón Exportar (DEC-027, permiso
// `<permissions>.export`); `filterOptionsRequest` (DEC-050): los campos de filtro con `facet: true` toman
// sus opciones del servidor, según los datos y los demás filtros.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ToggleOnIcon from '@mui/icons-material/ToggleOn';
import ToggleOffIcon from '@mui/icons-material/ToggleOff';
import useCanDo from 'hooks/useCanDo';
import useFilterOptions from 'hooks/useFilterOptions';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import DataTable from 'ui-component/extended/DataTable';
import ExportButton from 'ui-component/extended/ExportButton';
import FilterButton from 'ui-component/extended/FilterButton';
import LastModifiedCell from 'ui-component/extended/LastModifiedCell';
import MasterDialog from 'ui-component/extended/MasterDialog';
import StatusChip from 'ui-component/extended/StatusChip';
import StatusTabs from 'ui-component/extended/StatusTabs';
import { STATUS } from 'utils/constants';
import { quiet, statusSignal } from 'utils/signal';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

// Un catálogo sin resumen propio muestra el estado al lado del nombre en la tarjeta del teléfono.
const trailingColumns = (columns) => [
  {
    field: 'status',
    headerName: 'Estado',
    sortable: true,
    mobile: columns.some((c) => c.mobile === 'summary') ? 'badge' : 'summary',
    render: (row) => <StatusChip staId={row.staId} />
  },
  {
    field: 'updatedAt',
    headerName: 'Última modificación',
    sortable: true,
    mobile: 'footer',
    render: (row) => <LastModifiedCell name={row.updatedByName} date={row.updatedAt} />
  }
];

const quietStatusSignal = (row) => quiet(statusSignal(row));
const NO_FILTERS = [];

// Opciones de los filtros 'select' con `loadOptions`, pedidas una vez al montar.
function useLoadedOptions(filterFields) {
  const [loaded, setLoaded] = useState({});
  useEffect(() => {
    let active = true;
    const remote = filterFields.filter((field) => field.loadOptions);
    Promise.all(remote.map(async (field) => [field.key, await field.loadOptions().catch(() => [])])).then(
      (entries) => active && setLoaded(Object.fromEntries(entries))
    );
    return () => {
      active = false;
    };
  }, [filterFields]);
  return useMemo(() => filterFields.map((field) => (field.loadOptions ? { ...field, options: loaded[field.key] ?? [] } : field)), [filterFields, loaded]);
}

export default function MasterPage({
  title,
  description,
  icon,
  idField,
  api,
  permissions,
  columns,
  filterFields = NO_FILTERS,
  formFields,
  defaultSort = 'name',
  rowLabel = (row) => row.name,
  label,
  labelPlural,
  feminine = false,
  dialog: CustomDialog,
  extraActions,
  signal,
  exportRequest,
  exportFileName,
  filterOptionsRequest
}) {
  const canDo = useCanDo();
  const dialog = useRef(null);
  const filters = useListFilters();
  const list = useServerList(api.pagination, { filters: filters.applied, defaultSort });
  const { reload } = list;
  const fields = useFilterOptions({
    request: filterOptionsRequest,
    fields: useLoadedOptions(filterFields),
    params: { ...filters.draft, staId: list.staId },
    loading: list.loading
  });
  const allColumns = useMemo(() => [...columns, ...trailingColumns(columns)], [columns]);
  // Con el estado a la vista en la tarjeta, la franja no repite la etiqueta.
  const defaultSignal = columns.some((c) => c.mobile === 'summary') ? statusSignal : quietStatusSignal;
  const the = feminine ? 'la' : 'el';

  const run = useCallback(
    async (request, fallback) => {
      try {
        const { data } = await request();
        showSuccess(data.message);
        reload();
      } catch (err) {
        showError(apiErrorMessage(err, fallback));
      }
    },
    [reload]
  );

  const actions = useCallback(
    (row) => {
      const active = row.staId === STATUS.ACTIVE;
      return [
        ...(extraActions ? extraActions(row, reload) : []),
        {
          label: 'Editar',
          icon: <EditIcon fontSize="small" />,
          tone: 'edit',
          hidden: !canDo(`${permissions}.edit`),
          onClick: () => dialog.current.editItem(row)
        },
        {
          label: active ? 'Desactivar' : 'Activar',
          icon: active ? <ToggleOffIcon fontSize="small" /> : <ToggleOnIcon fontSize="small" />,
          tone: active ? 'neutral' : 'success',
          hidden: !canDo(`${permissions}.changeStatus`),
          confirm: active
            ? (r) => ({
                title: `¿Desactivar ${the} ${label} ${rowLabel(r)}?`,
                message: 'Deja de aparecer en los selectores. Lo que ya se registró con este dato no cambia.',
                confirmText: 'Desactivar'
              })
            : undefined,
          onClick: () => run(() => api.changeStatus(row[idField], active ? STATUS.INACTIVE : STATUS.ACTIVE), 'No se pudo cambiar el estado.')
        },
        {
          label: 'Eliminar',
          icon: <DeleteIcon fontSize="small" />,
          tone: 'danger',
          hidden: !canDo(`${permissions}.delete`),
          confirm: (r) => ({
            title: `¿Eliminar ${the} ${label} ${rowLabel(r)}?`,
            message: 'Deja de estar disponible. La acción queda registrada.',
            confirmText: 'Eliminar'
          }),
          onClick: () => run(() => api.remove(row[idField]), `No se pudo eliminar ${the} ${label}.`)
        }
      ];
    },
    [api, canDo, extraActions, idField, label, permissions, reload, rowLabel, run, the]
  );

  const canCreate = canDo(`${permissions}.create`);
  const canExport = Boolean(exportRequest) && canDo(`${permissions}.export`);
  const hasFilters = filters.activeCount > 0 || list.staId !== null;
  const newText = `${feminine ? 'Nueva' : 'Nuevo'} ${label}`;
  const none = feminine ? 'Ninguna' : 'Ningún';
  const createButton = useMemo(
    () =>
      canCreate && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => dialog.current.newItem()}>
          {newText}
        </Button>
      ),
    [canCreate, newText]
  );
  const headerActions = canExport ? (
    <Stack direction="row" spacing={1}>
      <ExportButton
        request={exportRequest}
        params={{ ...filters.applied, staId: list.staId, sortField: list.sort.field, sortOrder: list.sort.order }}
        disabled={list.loading || list.total === 0}
        fileName={exportFileName}
      />
      {createButton}
    </Stack>
  ) : (
    createButton
  );

  return (
    <MainCard icon={icon} title={title} description={description} actions={headerActions} hideTitleOnMobile>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
        <FilterButton fields={fields} filters={filters} />
        <Box sx={{ overflowX: 'auto' }}>
          <StatusTabs value={list.staId} onChange={list.setStaId} counts={list.statusCounts} />
        </Box>
      </Stack>
      <DataTable
        columns={allColumns}
        rows={list.rows}
        rowKey={idField}
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={signal ?? defaultSignal}
        filterFields={fields}
        filters={filters}
        emptyMessage={hasFilters ? `${none} ${label} coincide con los filtros.` : `Todavía no hay ${labelPlural}.`}
        emptyAction={!hasFilters && createButton}
      />
      {CustomDialog ? (
        <CustomDialog ref={dialog} onSaved={reload} />
      ) : (
        <MasterDialog ref={dialog} api={api} idField={idField} fields={formFields} label={label} feminine={feminine} onSaved={reload} />
      )}
    </MainCard>
  );
}

MasterPage.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  icon: PropTypes.elementType,
  idField: PropTypes.string.isRequired,
  api: PropTypes.shape({
    pagination: PropTypes.func.isRequired,
    get: PropTypes.func,
    save: PropTypes.func,
    changeStatus: PropTypes.func.isRequired,
    remove: PropTypes.func.isRequired
  }).isRequired,
  permissions: PropTypes.string.isRequired,
  columns: PropTypes.array.isRequired,
  filterFields: PropTypes.array,
  formFields: PropTypes.array,
  defaultSort: PropTypes.string,
  rowLabel: PropTypes.func,
  label: PropTypes.string.isRequired,
  labelPlural: PropTypes.string.isRequired,
  feminine: PropTypes.bool,
  dialog: PropTypes.elementType,
  extraActions: PropTypes.func,
  /** Semáforo propio de la tarjeta (utils/signal.js); por defecto, activo o inactivo. */
  signal: PropTypes.func,
  exportRequest: PropTypes.func,
  exportFileName: PropTypes.string,
  filterOptionsRequest: PropTypes.func
};
