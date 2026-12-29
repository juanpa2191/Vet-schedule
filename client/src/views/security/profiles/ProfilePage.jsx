// Perfiles: página de referencia de un CRUD (CRUD_STANDARD, paso 7). Ante una duda de forma, se copia esta.
import { useCallback, useMemo, useRef } from 'react';
import { Box, Button, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BadgeIcon from '@mui/icons-material/Badge';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import KeyIcon from '@mui/icons-material/Key';
import ToggleOnIcon from '@mui/icons-material/ToggleOn';
import ToggleOffIcon from '@mui/icons-material/ToggleOff';
import { changeStatusProfileAPI, deleteProfileAPI, paginationProfilesAPI } from 'api/requests/profilesApi';
import useCanDo from 'hooks/useCanDo';
import useListFilters from 'hooks/useListFilters';
import useServerList from 'hooks/useServerList';
import MainCard from 'ui-component/cards/MainCard';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import LastModifiedCell from 'ui-component/extended/LastModifiedCell';
import StatusChip from 'ui-component/extended/StatusChip';
import StatusTabs from 'ui-component/extended/StatusTabs';
import { STATUS } from 'utils/constants';
import { quiet, statusSignal } from 'utils/signal';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ProfileDialog from './components/ProfileDialog';
import ProfilePermissionsDialog from './components/ProfilePermissionsDialog';

// Constantes del módulo: props estables (FRONTEND_STANDARD, regla 13).
const FILTER_FIELDS = [
  { key: 'name', column: 'name', label: 'Nombre', type: 'text' },
  { key: 'description', column: 'description', label: 'Descripción', type: 'text' }
];

const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' },
  { field: 'description', headerName: 'Descripción', render: (row) => row.description || '—' },
  {
    field: 'usersCount',
    headerName: 'Usuarios',
    align: 'right',
    mobile: 'caption',
    renderMobile: (row) => `${row.usersCount} ${row.usersCount === 1 ? 'usuario' : 'usuarios'}`
  },
  { field: 'status', headerName: 'Estado', sortable: true, mobile: 'summary', render: (row) => <StatusChip staId={row.staId} /> },
  {
    field: 'updatedAt',
    headerName: 'Última modificación',
    sortable: true,
    mobile: 'footer',
    render: (row) => <LastModifiedCell name={row.updatedByName} date={row.updatedAt} />
  }
];

// El estado ya va a la vista: la franja solo pone el color.
const quietStatusSignal = (row) => quiet(statusSignal(row));

export default function ProfilePage() {
  const canDo = useCanDo();
  const dialog = useRef(null);
  const permissionsDialog = useRef(null);
  const filters = useListFilters();
  const list = useServerList(paginationProfilesAPI, { filters: filters.applied, defaultSort: 'name' });
  const { reload } = list;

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
    (row) => [
      {
        label: 'Editar',
        icon: <EditIcon fontSize="small" />,
        tone: 'edit',
        hidden: !canDo('security.profiles.edit'),
        onClick: () => dialog.current.editProfile(row)
      },
      {
        label: 'Permisos',
        icon: <KeyIcon fontSize="small" />,
        tone: 'info',
        hidden: !canDo('security.profiles.assign'),
        onClick: () => permissionsDialog.current.open(row)
      },
      {
        label: row.staId === STATUS.ACTIVE ? 'Desactivar' : 'Activar',
        icon: row.staId === STATUS.ACTIVE ? <ToggleOffIcon fontSize="small" /> : <ToggleOnIcon fontSize="small" />,
        tone: row.staId === STATUS.ACTIVE ? 'neutral' : 'success',
        hidden: !canDo('security.profiles.changeStatus'),
        onClick: () =>
          run(
            () => changeStatusProfileAPI(row.proId, row.staId === STATUS.ACTIVE ? STATUS.INACTIVE : STATUS.ACTIVE),
            'No se pudo cambiar el estado.'
          )
      },
      {
        label: 'Eliminar',
        icon: <DeleteIcon fontSize="small" />,
        tone: 'danger',
        hidden: !canDo('security.profiles.delete'),
        confirm: (r) => ({
          title: `¿Eliminar el perfil ${r.name}?`,
          message: 'El perfil deja de estar disponible. La acción queda en la bitácora.',
          confirmText: 'Eliminar'
        }),
        onClick: () => run(() => deleteProfileAPI(row.proId), 'No se pudo eliminar el perfil.')
      }
    ],
    [canDo, run]
  );

  const canCreate = canDo('security.profiles.create');
  const hasFilters = filters.activeCount > 0 || list.staId !== null;
  const createButton = useMemo(
    () =>
      canCreate && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => dialog.current.newProfile()}>
          Nuevo perfil
        </Button>
      ),
    [canCreate]
  );

  return (
    <MainCard
      icon={BadgeIcon}
      title="Perfiles"
      description="Grupos de permisos que se asignan a los usuarios."
      actions={createButton}
      hideTitleOnMobile
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}
      >
        <FilterButton fields={FILTER_FIELDS} filters={filters} />
        <Box sx={{ overflowX: 'auto' }}>
          <StatusTabs value={list.staId} onChange={list.setStaId} counts={list.statusCounts} />
        </Box>
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="proId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={quietStatusSignal}
        filterFields={FILTER_FIELDS}
        filters={filters}
        emptyMessage={hasFilters ? 'Ningún perfil coincide con los filtros.' : 'Todavía no hay perfiles.'}
        emptyAction={!hasFilters && createButton}
      />
      <ProfileDialog ref={dialog} onSaved={reload} />
      <ProfilePermissionsDialog ref={permissionsDialog} />
    </MainCard>
  );
}
