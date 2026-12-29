import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import PeopleIcon from '@mui/icons-material/People';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import KeyIcon from '@mui/icons-material/Key';
import ToggleOnIcon from '@mui/icons-material/ToggleOn';
import ToggleOffIcon from '@mui/icons-material/ToggleOff';
import { getProfilesSelectAPI } from 'api/requests/profilesApi';
import { changeStatusUserAPI, deleteUserAPI, paginationUsersAPI } from 'api/requests/usersApi';
import useAuth from 'hooks/useAuth';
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
import { statusSignal } from 'utils/signal';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import UserDialog from './components/UserDialog';
import UserPermissionsDialog from './components/UserPermissionsDialog';

const TEXT_FILTERS = [
  { key: 'name', column: 'name', label: 'Nombre o apellido', type: 'text' },
  { key: 'email', column: 'name', label: 'Correo', type: 'text' }
];

const COLUMNS = [
  {
    field: 'name',
    headerName: 'Nombre',
    sortable: true,
    mobile: 'title',
    renderMobile: (row) => row.fullName,
    render: (row) => (
      <Stack spacing={0}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {row.fullName}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {row.email}
        </Typography>
      </Stack>
    )
  },
  { field: 'email', headerName: 'Correo', desktop: false },
  { field: 'profile', headerName: 'Perfil', sortable: true, mobile: 'summary', render: (row) => row.profileName },
  { field: 'status', headerName: 'Estado', mobile: 'badge', render: (row) => <StatusChip staId={row.staId} /> },
  {
    field: 'updatedAt',
    headerName: 'Última modificación',
    sortable: true,
    mobile: 'footer',
    render: (row) => <LastModifiedCell name={row.updatedByName} date={row.updatedAt} />
  }
];

export default function UserPage() {
  const { user: me } = useAuth();
  const canDo = useCanDo();
  const dialog = useRef(null);
  const permissionsDialog = useRef(null);
  const filters = useListFilters();
  const list = useServerList(paginationUsersAPI, { filters: filters.applied, defaultSort: 'name' });
  const { reload } = list;
  const [profiles, setProfiles] = useState([]);

  useEffect(() => {
    getProfilesSelectAPI()
      .then(({ data }) => setProfiles(data))
      .catch((err) => showError(apiErrorMessage(err, 'No se pudieron cargar los perfiles.')));
  }, []);

  const fields = useMemo(
    () => [...TEXT_FILTERS, { key: 'proId', column: 'profile', label: 'Perfil', type: 'select', options: profiles }],
    [profiles]
  );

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
      // Sobre uno mismo no se ofrece desactivar ni eliminar (el servidor lo rechaza igual).
      const isSelf = row.useId === me?.useId;
      return [
        {
          label: 'Editar',
          icon: <EditIcon fontSize="small" />,
          tone: 'edit',
          hidden: !canDo('security.users.edit'),
          onClick: () => dialog.current.editUser(row)
        },
        {
          label: 'Permisos',
          icon: <KeyIcon fontSize="small" />,
          tone: 'info',
          hidden: !canDo('security.users.assign'),
          onClick: () => permissionsDialog.current.open(row)
        },
        {
          label: row.staId === STATUS.ACTIVE ? 'Desactivar' : 'Activar',
          icon: row.staId === STATUS.ACTIVE ? <ToggleOffIcon fontSize="small" /> : <ToggleOnIcon fontSize="small" />,
          tone: row.staId === STATUS.ACTIVE ? 'neutral' : 'success',
          hidden: isSelf || !canDo('security.users.changeStatus'),
          onClick: () =>
            run(
              () => changeStatusUserAPI(row.useId, row.staId === STATUS.ACTIVE ? STATUS.INACTIVE : STATUS.ACTIVE),
              'No se pudo cambiar el estado.'
            )
        },
        {
          label: 'Eliminar',
          icon: <DeleteIcon fontSize="small" />,
          tone: 'danger',
          hidden: isSelf || !canDo('security.users.delete'),
          confirm: (r) => ({
            title: `¿Eliminar a ${r.fullName}?`,
            message: 'Se cierran sus sesiones y ya no podrá ingresar.',
            confirmText: 'Eliminar'
          }),
          onClick: () => run(() => deleteUserAPI(row.useId), 'No se pudo eliminar el usuario.')
        }
      ];
    },
    [canDo, run, me?.useId]
  );

  const canCreate = canDo('security.users.create');
  const hasFilters = filters.activeCount > 0 || list.staId !== null;
  const createButton = useMemo(
    () =>
      canCreate && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => dialog.current.newUser()}>
          Nuevo usuario
        </Button>
      ),
    [canCreate]
  );

  return (
    <MainCard
      icon={PeopleIcon}
      title="Usuarios"
      description="Personas con acceso al sistema y su perfil."
      actions={createButton}
      hideTitleOnMobile
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}
      >
        <FilterButton fields={fields} filters={filters} />
        <Box sx={{ overflowX: 'auto' }}>
          <StatusTabs value={list.staId} onChange={list.setStaId} counts={list.statusCounts} />
        </Box>
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="useId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={statusSignal}
        filterFields={fields}
        filters={filters}
        emptyMessage={hasFilters ? 'Ningún usuario coincide con los filtros.' : 'Todavía no hay usuarios.'}
        emptyAction={!hasFilters && createButton}
      />
      <UserDialog ref={dialog} onSaved={reload} />
      <UserPermissionsDialog ref={permissionsDialog} />
    </MainCard>
  );
}
