// Especies (ADR-0006): catálogo global, declarado sobre MasterPage (DEC-021).
import PetsIcon from '@mui/icons-material/Pets';
import { speciesApi } from 'api/requests/speciesApi';
import MasterPage from 'ui-component/extended/MasterPage';

const COLUMNS = [{ field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' }];
const FILTER_FIELDS = [{ key: 'name', column: 'name', label: 'Nombre', type: 'text' }];
const FORM_FIELDS = [{ name: 'name', label: 'Nombre', required: true, maxLength: 80 }];

export default function SpeciesPage() {
  return (
    <MasterPage
      title="Especies"
      description="Especies de las mascotas que atiende la clínica."
      icon={PetsIcon}
      idField="speId"
      api={speciesApi}
      permissions="admin.species"
      columns={COLUMNS}
      filterFields={FILTER_FIELDS}
      formFields={FORM_FIELDS}
      label="especie"
      labelPlural="especies"
      feminine
    />
  );
}
