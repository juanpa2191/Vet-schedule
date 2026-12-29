// Servicios cobrables de la clínica (ADR-0017, decisión 2): el precio es el final, con IVA incluido, y
// `attention` dice qué atención cobra el servicio para sugerirlo al cobrar una consulta o una vacunación.
import MedicalServicesIcon from '@mui/icons-material/MedicalServices';
import { servicesApi } from 'api/requests/servicesApi';
import MasterPage from 'ui-component/extended/MasterPage';
import { fMoneyText } from 'utils/formatNumber';
import { ATTENTION_OPTIONS, attentionLabel, VAT_OPTIONS, vatLabel } from 'views/billing/billingTerms';

const COLUMNS = [
  { field: 'name', headerName: 'Nombre', sortable: true, mobile: 'title' },
  { field: 'price', headerName: 'Precio', sortable: true, align: 'right', mobile: 'summary', render: (row) => fMoneyText(row.price) },
  { field: 'vat', headerName: 'IVA', render: (row) => vatLabel(row.vat) },
  { field: 'attention', headerName: 'Se sugiere al cobrar', render: (row) => attentionLabel(row.attention) ?? '—' }
];
const FILTER_FIELDS = [
  { key: 'name', column: 'name', label: 'Nombre', type: 'text' },
  { key: 'attention', column: 'attention', label: 'Atención', type: 'select', options: ATTENTION_OPTIONS }
];
const HALF = { xs: 12, sm: 6 };
const FORM_FIELDS = [
  { name: 'name', label: 'Nombre', required: true, maxLength: 120 },
  { name: 'code', label: 'Código (opcional)', maxLength: 40, grid: HALF },
  { name: 'price', label: 'Precio con IVA incluido', type: 'money', required: true, grid: HALF },
  { name: 'vat', label: 'IVA', type: 'select', options: VAT_OPTIONS, required: true, grid: HALF, helperText: 'Lo define el contador de la clínica.' },
  {
    name: 'attention',
    label: 'Se sugiere al cobrar (opcional)',
    type: 'select',
    options: ATTENTION_OPTIONS,
    grid: HALF,
    helperText: 'Al cobrar una consulta o vacunación cerrada se propone este servicio.'
  }
];

export default function ServicesPage() {
  return (
    <MasterPage
      title="Servicios"
      description="Lo que cobra la clínica: consultas, procedimientos, baños y demás, con su precio e IVA."
      icon={MedicalServicesIcon}
      idField="svcId"
      api={servicesApi}
      permissions="admin.services"
      columns={COLUMNS}
      filterFields={FILTER_FIELDS}
      formFields={FORM_FIELDS}
      label="servicio"
      labelPlural="servicios"
    />
  );
}
