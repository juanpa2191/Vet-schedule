// Propietarios (ADR-0007): listado sobre MasterPage (DEC-021) con su diálogo propio (el alta pide la
// autorización de datos) y la ficha con consentimientos y mascotas.
import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chip } from '@mui/material';
import PeopleIcon from '@mui/icons-material/People';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { ownersListApi } from 'api/requests/ownersApi';
import MasterPage from 'ui-component/extended/MasterPage';
import { quiet, statusSignal, yellow } from 'utils/signal';
import OwnerDialog from './components/OwnerDialog';
import OwnerDetailDialog from './components/OwnerDetailDialog';
import { consentSummary } from './ownerTerms';

const consentChip = (row, label) => (
  <Chip size="small" color={row.consent ? 'success' : 'warning'} variant="outlined" label={label} />
);
const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' },
  { field: 'document', headerName: 'Documento', sortable: true, render: (row) => `${row.documentType} ${row.documentNumber}` },
  { field: 'mobile', headerName: 'Móvil', mobile: 'caption' },
  { field: 'petsCount', headerName: 'Mascotas', align: 'right' },
  {
    field: 'consent',
    headerName: 'Autorización',
    mobile: 'summary',
    render: (row) => consentChip(row, consentSummary(row.consent)),
    // En la tarjeta el texto completo deja sin lugar al nombre: va el corto, y el completo en "Ver detalle".
    renderMobile: (row) => consentChip(row, row.consent ? 'Autorizado' : 'Sin autorización')
  },
  { field: 'consentDetail', headerName: 'Autorización', desktop: false, render: (row) => consentSummary(row.consent) }
];
const FILTER_FIELDS = [{ key: 'search', column: 'name', label: 'Documento, nombre o móvil', type: 'text' }];
const ownerSignal = (row) => (row.consent ? statusSignal(row) : quiet(yellow('Sin consentimiento')));

export default function OwnersPage() {
  const detail = useRef(null);
  const [params, setParams] = useSearchParams();

  // Llegada desde un enlace (la bandeja de WhatsApp): `?ownId=` abre la ficha de ese propietario.
  useEffect(() => {
    const ownId = params.get('ownId');
    if (!ownId) return;
    detail.current?.open({ ownId });
    setParams({}, { replace: true });
  }, [params, setParams]);
  const extraActions = useCallback(
    (row, reload) => [
      {
        label: 'Ver ficha',
        icon: <VisibilityIcon fontSize="small" />,
        tone: 'info',
        onClick: () => detail.current.open(row, reload)
      }
    ],
    []
  );

  return (
    <>
      <MasterPage
        title="Propietarios"
        description="Tutores de las mascotas, con su autorización de datos."
        icon={PeopleIcon}
        idField="ownId"
        api={ownersListApi}
        permissions="clinical.owners"
        columns={COLUMNS}
        filterFields={FILTER_FIELDS}
        dialog={OwnerDialog}
        extraActions={extraActions}
        signal={ownerSignal}
        label="propietario"
        labelPlural="propietarios"
      />
      <OwnerDetailDialog ref={detail} />
    </>
  );
}
