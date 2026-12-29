// Mascotas (ADR-0008): listado sobre MasterPage (DEC-021) con su diálogo propio y la ficha. Busca por
// nombre, número de historia (#12), microchip o propietario. Cada fila lleva la foto de la mascota (ADR-0020).
import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Stack, Typography } from '@mui/material';
import PetsIcon from '@mui/icons-material/Pets';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { petsListApi } from 'api/requests/petsApi';
import { speciesApi } from 'api/requests/speciesApi';
import MasterPage from 'ui-component/extended/MasterPage';
import PetDialog from './components/PetDialog';
import PetDetailDialog from './components/PetDetailDialog';
import PetAvatar from './components/PetAvatar';
import { ageLabel } from './petTerms';

const speciesOptions = () => speciesApi.select().then(({ data }) => data);

const COLUMNS = [
  { field: 'recordNumber', headerName: 'Historia', sortable: true, align: 'right', mobile: 'summary', renderMobile: (row) => `#${row.recordNumber}` },
  {
    field: 'name',
    headerName: 'Nombre',
    sortable: true,
    mobile: 'title',
    render: (row) => (
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <PetAvatar petId={row.petId} photoAttId={row.photoAttId} name={row.name} size="small" />
        <Stack>
          <span>{row.name}</span>
          {row.deceasedAt && (
            <Typography variant="caption" color="text.secondary">
              Fallecida
            </Typography>
          )}
        </Stack>
      </Stack>
    )
  },
  { field: 'species', headerName: 'Especie y raza', render: (row) => [row.speciesName, row.breedName].filter(Boolean).join(' · ') },
  { field: 'age', headerName: 'Edad', render: (row) => ageLabel(row.age) },
  { field: 'owner', headerName: 'Propietario', sortable: true, mobile: 'caption', render: (row) => row.ownerName }
];
const FILTER_FIELDS = [
  { key: 'search', column: 'name', label: 'Nombre, historia, microchip o propietario', type: 'text' },
  { key: 'speId', column: 'species', label: 'Especie', type: 'select', loadOptions: speciesOptions }
];

export default function PetsPage() {
  const detail = useRef(null);
  const [params, setParams] = useSearchParams();

  // Llegada desde un enlace (la bandeja de WhatsApp): `?petId=` abre la ficha de ese mascota.
  useEffect(() => {
    const petId = params.get('petId');
    if (!petId) return;
    detail.current?.open({ petId });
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
        title="Mascotas"
        description="Pacientes de la clínica, con su número de historia."
        icon={PetsIcon}
        idField="petId"
        api={petsListApi}
        permissions="clinical.pets"
        columns={COLUMNS}
        filterFields={FILTER_FIELDS}
        dialog={PetDialog}
        extraActions={extraActions}
        label="mascota"
        labelPlural="mascotas"
        feminine
      />
      <PetDetailDialog ref={detail} />
    </>
  );
}
