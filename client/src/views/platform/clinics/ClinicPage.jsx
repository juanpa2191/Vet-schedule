// Clínicas de la plataforma (ADR-0015, decisión 4): el administrador de la plataforma da de alta las
// clínicas clientes con su primer administrador, edita sus datos y las suspende o reactiva. Suspender
// bloquea el ingreso de todos sus usuarios y conserva los datos. Forma de ProfilePage (CRUD_STANDARD,
// paso 7); móvil primero (DEC-040): tarjetas por debajo de md y filtros y pestañas en una columna.
import { useCallback, useMemo, useRef, useState } from 'react';
import { Box, Button, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DomainIcon from '@mui/icons-material/Domain';
import EditIcon from '@mui/icons-material/Edit';
import BlockIcon from '@mui/icons-material/Block';
import RestoreIcon from '@mui/icons-material/Restore';
import { changeStatusClinicAPI, paginationClinicsAPI } from 'api/requests/clinicsApi';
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
import { fDate } from 'utils/formatDate';
import { fFileSize } from 'utils/formatNumber';
import { green, quiet, yellow } from 'utils/signal';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import ClinicDialog from './components/ClinicDialog';
import TemporaryPasswordDialog from './components/TemporaryPasswordDialog';

// Constantes del módulo: props estables (FRONTEND_STANDARD, regla 13).
const STATUS_TAB_LABELS = { all: 'Todas', active: 'Activas', inactive: 'Suspendidas' };
const CLINIC_STATUS_LABELS = { [STATUS.ACTIVE]: 'Activa', [STATUS.INACTIVE]: 'Suspendida' };

const FILTER_FIELDS = [
  { key: 'name', column: 'name', label: 'Nombre', type: 'text' },
  { key: 'taxId', column: 'taxId', label: 'NIT', type: 'text' },
  { key: 'city', column: 'city', label: 'Ciudad', type: 'text' }
];

const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' },
  { field: 'taxId', headerName: 'NIT' },
  { field: 'city', headerName: 'Ciudad', sortable: true, mobile: 'caption' },
  { field: 'usersCount', headerName: 'Usuarios', align: 'right' },
  // Espacio de los adjuntos, activos y anulados (ADR-0020, decisión 11): para decidir si se cobra o limita.
  { field: 'storageBytes', headerName: 'Espacio usado', align: 'right', render: (row) => fFileSize(row.storageBytes ?? 0) },
  { field: 'createdAt', headerName: 'Alta', sortable: true, render: (row) => fDate(row.createdAt) || '—' },
  {
    field: 'status',
    headerName: 'Estado',
    sortable: true,
    mobile: 'summary',
    render: (row) => <StatusChip staId={row.staId} label={CLINIC_STATUS_LABELS[row.staId] ?? row.statusName} />
  },
  {
    field: 'updatedAt',
    headerName: 'Última modificación',
    mobile: 'footer',
    render: (row) => <LastModifiedCell name={row.updatedByName} date={row.updatedAt} />
  }
];

const clinicSignal = (row) => (row.staId === STATUS.ACTIVE ? green('Activa') : quiet(yellow('Suspendida')));

export default function ClinicPage() {
  const canDo = useCanDo();
  const dialog = useRef(null);
  const [credentials, setCredentials] = useState(null);
  const filters = useListFilters();
  const list = useServerList(paginationClinicsAPI, { filters: filters.applied, defaultSort: 'name' });
  const { reload } = list;

  const changeStatus = useCallback(
    async (row, staId) => {
      try {
        const { data } = await changeStatusClinicAPI(row.cliId, staId);
        showSuccess(data.message);
        reload();
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cambiar el estado de la clínica.'));
      }
    },
    [reload]
  );

  const actions = useCallback(
    (row) => {
      const active = row.staId === STATUS.ACTIVE;
      return [
        {
          label: 'Editar',
          icon: <EditIcon fontSize="small" />,
          tone: 'edit',
          hidden: !canDo('platform.clinics.edit'),
          onClick: () => dialog.current.editClinic(row)
        },
        {
          label: active ? 'Suspender' : 'Reactivar',
          icon: active ? <BlockIcon fontSize="small" /> : <RestoreIcon fontSize="small" />,
          tone: active ? 'danger' : 'success',
          hidden: !canDo('platform.clinics.suspend'),
          confirm: (r) =>
            active
              ? {
                  title: `¿Suspender la clínica ${r.name}?`,
                  message:
                    'Ninguno de sus usuarios podrá entrar y se cierran las sesiones abiertas. Los datos de la clínica se conservan y se puede reactivar después.',
                  confirmText: 'Suspender',
                  tone: 'danger'
                }
              : {
                  title: `¿Reactivar la clínica ${r.name}?`,
                  message: 'Sus usuarios activos vuelven a poder entrar.',
                  confirmText: 'Reactivar',
                  tone: 'primary'
                },
          onClick: () => changeStatus(row, active ? STATUS.INACTIVE : STATUS.ACTIVE)
        }
      ];
    },
    [canDo, changeStatus]
  );

  // Un reintento con la misma clave no trae la contraseña: solo se muestra la primera vez.
  const onCreated = useCallback((data) => {
    if (data?.temporaryPassword) setCredentials({ adminEmail: data.adminEmail, temporaryPassword: data.temporaryPassword });
  }, []);

  const canCreate = canDo('platform.clinics.create');
  const hasFilters = filters.activeCount > 0 || list.staId !== null;
  const createButton = useMemo(
    () =>
      canCreate && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => dialog.current.newClinic()} sx={{ minHeight: 44 }}>
          Nueva clínica
        </Button>
      ),
    [canCreate]
  );

  return (
    <MainCard
      hideTitleOnMobile
      icon={DomainIcon}
      title="Clínicas"
      description="Veterinarias clientes de la plataforma. Cada una ve solo su información."
      actions={createButton}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}
      >
        <FilterButton fields={FILTER_FIELDS} filters={filters} />
        <Box sx={{ overflowX: 'auto' }}>
          <StatusTabs value={list.staId} onChange={list.setStaId} counts={list.statusCounts} labels={STATUS_TAB_LABELS} />
        </Box>
      </Stack>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        rowKey="cliId"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.setPage}
        onRowsPerPageChange={list.setRowsPerPage}
        sort={list.sort}
        onSortChange={list.setSort}
        loading={list.loading}
        actions={actions}
        signal={clinicSignal}
        filterFields={FILTER_FIELDS}
        filters={filters}
        emptyMessage={hasFilters ? 'Ninguna clínica coincide con los filtros.' : 'Todavía no hay clínicas.'}
        emptyAction={!hasFilters && createButton}
      />
      <ClinicDialog ref={dialog} onSaved={reload} onCreated={onCreated} />
      <TemporaryPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </MainCard>
  );
}
