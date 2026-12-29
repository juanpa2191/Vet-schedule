// Municipios con su código DANE (ADR-0017): catálogo global para la factura electrónica. Lo mantiene la
// plataforma; las clínicas solo lo consultan al elegir su municipio y el de sus clientes.
import PlaceIcon from '@mui/icons-material/Place';
import { municipalitiesApi } from 'api/requests/municipalitiesApi';
import MasterPage from 'ui-component/extended/MasterPage';

const COLUMNS = [
  { field: 'code', headerName: 'Código DANE', sortable: true },
  { field: 'name', headerName: 'Municipio', sortable: true, mobile: 'title' },
  { field: 'department', headerName: 'Departamento', sortable: true, mobile: 'summary' }
];
const FILTER_FIELDS = [
  { key: 'name', column: 'name', label: 'Municipio', type: 'text' },
  { key: 'department', column: 'department', label: 'Departamento', type: 'text' },
  { key: 'code', column: 'code', label: 'Código DANE', type: 'text' }
];
const FORM_FIELDS = [
  { name: 'code', label: 'Código DANE (5 dígitos)', required: true, maxLength: 5 },
  { name: 'name', label: 'Municipio', required: true, maxLength: 100 },
  { name: 'department', label: 'Departamento', required: true, maxLength: 60 }
];

export default function MunicipalitiesPage() {
  return (
    <MasterPage
      title="Municipios"
      description="Municipios de Colombia con su código DANE, para la factura electrónica."
      icon={PlaceIcon}
      idField="munId"
      api={municipalitiesApi}
      permissions="admin.municipalities"
      columns={COLUMNS}
      filterFields={FILTER_FIELDS}
      formFields={FORM_FIELDS}
      label="municipio"
      labelPlural="municipios"
    />
  );
}
