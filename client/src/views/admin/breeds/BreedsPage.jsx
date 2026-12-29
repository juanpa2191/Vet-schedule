// Razas (ADR-0006): cada una de una especie; el nombre es único dentro de su especie.
import CategoryIcon from '@mui/icons-material/Category';
import { breedsApi } from 'api/requests/breedsApi';
import { speciesApi } from 'api/requests/speciesApi';
import MasterPage from 'ui-component/extended/MasterPage';

const speciesOptions = (includeId) => speciesApi.select(includeId ? { includeId } : {}).then(({ data }) => data);

const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' },
  { field: 'speId', headerName: 'Especie', sortable: true, mobile: 'summary', render: (row) => row.speIdName ?? '—' }
];
const FILTER_FIELDS = [
  { key: 'name', column: 'name', label: 'Nombre', type: 'text' },
  { key: 'speId', column: 'speId', label: 'Especie', type: 'select', loadOptions: speciesOptions }
];
const FORM_FIELDS = [
  { name: 'speId', label: 'Especie', type: 'select', required: true, loadOptions: speciesOptions },
  { name: 'name', label: 'Nombre', required: true, maxLength: 80 }
];

export default function BreedsPage() {
  return (
    <MasterPage
      title="Razas"
      description="Razas por especie, para el registro de las mascotas."
      icon={CategoryIcon}
      idField="breId"
      api={breedsApi}
      permissions="admin.breeds"
      columns={COLUMNS}
      filterFields={FILTER_FIELDS}
      formFields={FORM_FIELDS}
      label="raza"
      labelPlural="razas"
      feminine
    />
  );
}
