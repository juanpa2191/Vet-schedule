// Vacunas (ADR-0006): de la clínica; los días de refuerzo proponen la próxima dosis (ADR-0011).
import VaccinesIcon from '@mui/icons-material/Vaccines';
import { speciesApi } from 'api/requests/speciesApi';
import { vaccinesApi } from 'api/requests/vaccinesApi';
import MasterPage from 'ui-component/extended/MasterPage';

const speciesOptions = (includeId) => speciesApi.select(includeId ? { includeId } : {}).then(({ data }) => data);

const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' },
  { field: 'speId', headerName: 'Especie', sortable: true, mobile: 'caption', render: (row) => row.speIdName ?? 'Todas' },
  {
    field: 'boosterDays',
    headerName: 'Refuerzo',
    sortable: true,
    align: 'right',
    mobile: 'summary',
    render: (row) => (row.boosterDays ? `${row.boosterDays} días` : '—'),
    renderMobile: (row) => (row.boosterDays ? `Refuerzo: ${row.boosterDays} días` : 'Sin refuerzo')
  }
];
const FILTER_FIELDS = [
  { key: 'name', column: 'name', label: 'Nombre', type: 'text' },
  { key: 'speId', column: 'speId', label: 'Especie', type: 'select', loadOptions: speciesOptions }
];
const FORM_FIELDS = [
  { name: 'name', label: 'Nombre', required: true, maxLength: 80 },
  { name: 'speId', label: 'Especie', type: 'select', loadOptions: speciesOptions, helperText: 'Vacía si sirve para cualquier especie.' },
  { name: 'boosterDays', label: 'Días de refuerzo', type: 'number', min: 1, max: 1095, helperText: 'Días hasta la próxima dosis. Vacío si no tiene refuerzo.' }
];

export default function VaccinesPage() {
  return (
    <MasterPage
      title="Vacunas"
      description="Vacunas que aplica la clínica y cada cuánto se refuerzan."
      icon={VaccinesIcon}
      idField="vcnId"
      api={vaccinesApi}
      permissions="admin.vaccines"
      columns={COLUMNS}
      filterFields={FILTER_FIELDS}
      formFields={FORM_FIELDS}
      label="vacuna"
      labelPlural="vacunas"
      feminine
    />
  );
}
