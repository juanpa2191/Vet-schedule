// Muestra de los componentes reutilizables (solo en desarrollo: la ruta no existe en el build de
// producción). Sirve para verlos en el teléfono y en escritorio, en claro y oscuro, y como
// documentación viva del catálogo (engineering/REUSE_CATALOG.md). Los datos son de ejemplo.
import { useMemo, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Box, Button, Grid, Stack, Typography } from '@mui/material';
import WidgetsIcon from '@mui/icons-material/Widgets';
import PeopleIcon from '@mui/icons-material/People';
import PaidIcon from '@mui/icons-material/Paid';
import EventIcon from '@mui/icons-material/Event';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { addDays, setHours, startOfDay } from 'date-fns';
import MainCard from 'ui-component/cards/MainCard';
import SubCard from 'ui-component/cards/SubCard';
import TextInput from 'ui-component/forms/TextInput';
import NumberField from 'ui-component/forms/NumberField';
import MoneyField from 'ui-component/forms/MoneyField';
import PercentField from 'ui-component/forms/PercentField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import CheckboxField from 'ui-component/forms/CheckboxField';
import SwitchField from 'ui-component/forms/SwitchField';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import DateField from 'ui-component/forms/DateField';
import DateTimeField from 'ui-component/forms/DateTimeField';
import DateRangeField from 'ui-component/forms/DateRangeField';
import FormSection from 'ui-component/forms/FormSection';
import IntervalField from 'ui-component/forms/IntervalField';
import WithCreateButton from 'ui-component/forms/WithCreateButton';
import DataTable from 'ui-component/extended/DataTable';
import FilterButton from 'ui-component/extended/FilterButton';
import StatusChip from 'ui-component/extended/StatusChip';
import StatusTabs from 'ui-component/extended/StatusTabs';
import useListFilters from 'hooks/useListFilters';
import EditableList from 'ui-component/forms/EditableList';
import SearchInput from 'ui-component/forms/SearchInput';
import LabelValue from 'ui-component/display/LabelValue';
import EmptyState from 'ui-component/display/EmptyState';
import ErrorState from 'ui-component/display/ErrorState';
import Spinner from 'ui-component/display/Spinner';
import StatCard from 'ui-component/display/StatCard';
import UserAvatar from 'ui-component/display/UserAvatar';
import EventCalendar from 'ui-component/calendar/EventCalendar';
import ChartCard from 'ui-component/charts/ChartCard';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { fMoneyText, fNumber, fPercentText } from 'utils/formatNumber';
import { STATUS } from 'utils/constants';
import { green, red, yellow } from 'utils/signal';
import { includesText } from 'utils/text';
import { showSuccess } from 'services/ToastService';

const DOCUMENT_TYPES = [
  { value: 1, label: 'Cédula de ciudadanía' },
  { value: 2, label: 'Cédula de extranjería' },
  { value: 3, label: 'Tarjeta de identidad' },
  { value: 4, label: 'Pasaporte' },
  { value: 5, label: 'NIT' }
];

const CITIES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga', 'Pereira', 'Manizales', 'Cúcuta', 'Ibagué'].map(
  (city, index) => ({ value: index + 1, label: city })
);

// Búsqueda "en el servidor" simulada, para ver SearchSelect con loadOptions.
const searchCities = (text) =>
  new Promise((resolve) => {
    setTimeout(() => resolve(CITIES.filter((city) => city.label.toLowerCase().includes(text.toLowerCase()))), 400);
  });

const sampleEvents = () => {
  const today = startOfDay(new Date());
  return [
    { id: 1, title: 'Reunión de seguimiento', start: setHours(today, 9), end: setHours(today, 10), color: 'primary' },
    { id: 2, title: 'Entrega de informe', start: setHours(addDays(today, 1), 14), end: setHours(addDays(today, 1), 15), color: 'success' },
    { id: 3, title: 'Vencimiento de póliza', start: addDays(today, 3), end: addDays(today, 3), allDay: true, color: 'warning' },
    {
      id: 4,
      title: 'Mantenimiento del servidor',
      start: setHours(addDays(today, 5), 22),
      end: setHours(addDays(today, 5), 23),
      color: 'error'
    },
    { id: 5, title: 'Capacitación', start: setHours(addDays(today, -2), 8), end: setHours(addDays(today, -2), 12), color: 'secondary' }
  ];
};

// Columnas de la lista editable de ejemplo: fuera del componente, como toda configuración fija.
const ITEM_COLUMNS = [
  {
    name: 'description',
    label: 'Descripción',
    width: '2fr',
    render: (props) => <TextInput {...props} maxLength={80} rules={{ required: 'Escribe la descripción.' }} />
  },
  { name: 'quantity', label: 'Cantidad', width: '110px', render: (props) => <NumberField {...props} min={1} max={999} /> },
  {
    name: 'unitValue',
    label: 'Valor unitario',
    width: '180px',
    render: (props) => <MoneyField {...props} rules={{ required: 'Escribe el valor.' }} />
  },
  { name: 'dueDate', label: 'Vence', width: '190px', render: (props) => <DateField {...props} /> }
];
const NEW_ITEM = () => ({ description: '', quantity: 1, unitValue: '', dueDate: null });

// Listado de ejemplo: cada columna dice su papel en la tarjeta del teléfono (DEC-053) y cada filtro, su columna (DEC-051).
const LIST_ROWS = [
  { id: 1, name: 'Comercial Andina', city: 'Bogotá', balance: '0.00', dueDate: '2026-12-01', staId: STATUS.ACTIVE, light: green('Al día') },
  {
    id: 2,
    name: 'Servicios del Norte',
    city: 'Barranquilla',
    balance: '1250000.00',
    dueDate: '2027-01-15',
    staId: STATUS.ACTIVE,
    light: yellow('Por vencer')
  },
  {
    id: 3,
    name: 'Distribuciones El Prado',
    city: 'Medellín',
    balance: '480500.50',
    dueDate: '2026-10-30',
    staId: STATUS.INACTIVE,
    light: red('Vencida')
  }
];
const LIST_COLUMNS = [
  { field: 'name', headerName: 'Cliente', mobile: 'title' },
  { field: 'city', headerName: 'Ciudad' },
  { field: 'dueDate', headerName: 'Vence', mobile: 'caption', render: (row) => fDateOnly(row.dueDate) },
  { field: 'balance', headerName: 'Saldo', align: 'right', mobile: 'summary', render: (row) => fMoneyText(row.balance) },
  { field: 'status', headerName: 'Estado', mobile: 'badge', render: (row) => <StatusChip staId={row.staId} /> }
];
const LIST_FILTERS = [
  { key: 'name', column: 'name', label: 'Cliente', type: 'text' },
  {
    key: 'city',
    column: 'city',
    label: 'Ciudad',
    type: 'select',
    options: ['Barranquilla', 'Bogotá', 'Medellín'].map((city) => ({ value: city, label: city }))
  }
];
const LIST_COUNTS = { [STATUS.ACTIVE]: 2, [STATUS.INACTIVE]: 1 };
const LIST_ACTIONS = () => [
  { label: 'Ver', tone: 'info', icon: <VisibilityIcon fontSize="small" />, onClick: (row) => showSuccess(row.name) }
];
const listSignal = (row) => row.light;
const noop = () => {};

function ListDemo() {
  const filters = useListFilters();
  const [staId, setStaId] = useState(null);
  const { name = '', city } = filters.applied;
  const rows = LIST_ROWS.filter(
    (row) => includesText(row.name, name) && (!city || row.city === city) && (staId === null || row.staId === staId)
  );
  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}
      >
        <FilterButton fields={LIST_FILTERS} filters={filters} />
        <StatusTabs value={staId} onChange={setStaId} counts={LIST_COUNTS} />
      </Stack>
      <DataTable
        columns={LIST_COLUMNS}
        rows={rows}
        rowKey="id"
        total={rows.length}
        page={0}
        rowsPerPage={10}
        onPageChange={noop}
        onRowsPerPageChange={noop}
        actions={LIST_ACTIONS}
        signal={listSignal}
        filterFields={LIST_FILTERS}
        filters={filters}
        emptyMessage="Ningún registro coincide con los filtros."
      />
    </>
  );
}

function Section({ title, children }) {
  return (
    <Box component="section" sx={{ mb: 4 }}>
      <Typography variant="h3" component="h2" sx={{ mb: 2 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function FormDemo() {
  const methods = useForm({
    mode: 'onBlur',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      notes: '',
      quantity: null,
      amount: '1234567.5',
      rate: '12.5',
      documentType: null,
      cities: [],
      city: null,
      acceptsTerms: false,
      notifications: true,
      priority: 'media',
      dueDate: null,
      meetingAt: null,
      repeatMonths: '',
      items: [{ itemId: 15, description: 'Cuota de manejo', quantity: 1, unitValue: '18500', dueDate: null }]
    }
  });
  const values = useWatch({ control: methods.control });

  return (
    <FormProvider {...methods}>
      <Box component="form" noValidate onSubmit={methods.handleSubmit(() => showSuccess('Formulario válido.'))}>
        <Stack spacing={2}>
          <FormSection title="Datos básicos">
            <Grid size={{ xs: 12, md: 6 }}>
              <TextInput name="name" label="Nombre" maxLength={60} rules={{ required: 'El nombre es obligatorio.' }} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextInput name="email" label="Correo" type="email" autoComplete="email" />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextInput name="password" label="Contraseña" type="password" autoComplete="new-password" />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <NumberField name="quantity" label="Cantidad" min={0} max={999} helperText="Entero entre 0 y 999." />
            </Grid>
            <Grid size={12}>
              <TextInput name="notes" label="Observaciones" type="textarea" maxLength={250} />
            </Grid>
          </FormSection>

          <FormSection title="Importes" onAdd={() => showSuccess('Aquí se abriría el formulario para agregar.')} addLabel="Agregar cuota">
            <Grid size={{ xs: 12, md: 6 }}>
              <MoneyField name="amount" label="Valor" rules={{ required: 'El valor es obligatorio.' }} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <PercentField name="rate" label="Tasa" />
            </Grid>
          </FormSection>

          <EditableList
            name="items"
            title="Ítems"
            rowLabel="Ítem"
            addLabel="Agregar ítem"
            columns={ITEM_COLUMNS}
            newRow={NEW_ITEM}
            min={1}
            minMessage="Agrega al menos un ítem."
            max={10}
            footer={
              <Typography variant="body2" color="text.secondary">
                {values.items?.length ?? 0} de 10 ítems. Se guardan junto con el registro; el servidor sincroniza por diferencia (los que
                traen itemId se actualizan, los nuevos se crean, los que faltan se eliminan).
              </Typography>
            }
          />

          <FormSection title="Selección">
            <Grid size={{ xs: 12, md: 6 }}>
              <WithCreateButton label="Nuevo tipo de documento" onCreate={() => showSuccess('Aquí se abriría el formulario para crear.')}>
                <SearchSelect
                  name="documentType"
                  label="Tipo de documento"
                  options={DOCUMENT_TYPES}
                  rules={{ required: 'Elige un tipo.' }}
                />
              </WithCreateButton>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <SearchSelect name="city" label="Ciudad (búsqueda en el servidor)" loadOptions={searchCities} />
            </Grid>
            <Grid size={12}>
              <SearchSelect name="cities" label="Ciudades (varias)" options={CITIES} multiple />
            </Grid>
            <Grid size={12}>
              <RadioGroupField
                name="priority"
                label="Prioridad"
                options={[
                  { value: 'baja', label: 'Baja' },
                  { value: 'media', label: 'Media' },
                  { value: 'alta', label: 'Alta' }
                ]}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <CheckboxField name="acceptsTerms" label="Acepto los términos" rules={{ required: 'Debes aceptar los términos.' }} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <SwitchField name="notifications" label="Enviar avisos por correo" />
            </Grid>
          </FormSection>

          <FormSection title="Fechas">
            <Grid size={{ xs: 12, md: 6 }}>
              <DateField name="dueDate" label="Fecha de vencimiento" rules={{ required: 'La fecha es obligatoria.' }} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <DateTimeField name="meetingAt" label="Reunión" />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <IntervalField name="repeatMonths" label="Se repite" emptyLabel="No se repite" />
            </Grid>
          </FormSection>

          <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button color="inherit" onClick={() => methods.reset()} sx={{ minHeight: 44 }}>
              Limpiar
            </Button>
            <Button type="submit" variant="contained" color="secondary" sx={{ minHeight: 44 }}>
              Validar
            </Button>
          </Stack>

          <SubCard title="Valores del formulario (lo que recibiría el servidor)">
            <Box component="pre" sx={{ m: 0, fontSize: 12, overflowX: 'auto' }} data-testid="form-values">
              {JSON.stringify(values, null, 2)}
            </Box>
          </SubCard>
        </Stack>
      </Box>
    </FormProvider>
  );
}

export default function ComponentsPage() {
  const [range, setRange] = useState({ from: '', to: '' });
  const [search, setSearch] = useState('');
  const events = useMemo(sampleEvents, []);
  const [selectedEvent, setSelectedEvent] = useState(null);

  return (
    <MainCard
      icon={WidgetsIcon}
      title="Componentes"
      description="Muestra de los componentes reutilizables (solo en desarrollo)."
      hideTitleOnMobile
    >
      <Section title="Listado">
        <ListDemo />
      </Section>

      <Section title="Formularios">
        <FormDemo />
      </Section>

      <Section title="Filtros">
        <Stack spacing={2}>
          <SearchInput onSearch={setSearch} label="Buscar" placeholder="Buscar por nombre…" />
          <Typography variant="caption" color="text.secondary">
            Búsqueda aplicada: {search || '(vacía)'}
          </Typography>
          <DateRangeField value={range} onChange={setRange} />
          <Typography variant="caption" color="text.secondary">
            Rango: {JSON.stringify(range)}
          </Typography>
        </Stack>
      </Section>

      <Section title="Indicadores">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title="Usuarios activos"
              value={fNumber(1284)}
              icon={PeopleIcon}
              trend="up"
              trendLabel="+8 %"
              caption="vs. mes anterior"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title="Recaudo del mes"
              value={fMoneyText('45780320.5')}
              icon={PaidIcon}
              color="success"
              trend="down"
              trendLabel="-3 %"
              caption="vs. mes anterior"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title="Eventos de la semana"
              value={fNumber(events.length)}
              icon={EventIcon}
              color="secondary"
              trend="flat"
              trendLabel="igual"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard title="Cargando" loading icon={EventIcon} color="warning" />
          </Grid>
        </Grid>
      </Section>

      <Section title="Gráficos">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <ChartCard
              title="Recaudo mensual"
              subtitle="Millones de pesos"
              type="line"
              labels={['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun']}
              series={[
                { label: 'Este año', data: [32, 41, 38, 45, 51, 47], area: true },
                { label: 'Año anterior', data: [28, 30, 35, 33, 40, 42], color: 'secondary' }
              ]}
            />
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <ChartCard
              title="Usuarios por perfil"
              type="donut"
              data={[
                { label: 'Administradores', value: 4 },
                { label: 'Operadores', value: 18 },
                { label: 'Consulta', value: 31 }
              ]}
              valueFormatter={(value) => fNumber(value)}
            />
          </Grid>
          <Grid size={{ xs: 12, lg: 6 }}>
            <ChartCard
              title="Solicitudes por estado"
              type="bar"
              labels={['Nuevas', 'En revisión', 'Aprobadas', 'Rechazadas']}
              series={[{ label: 'Solicitudes', data: [24, 13, 40, 6], color: 'info' }]}
            />
          </Grid>
          <Grid size={{ xs: 12, lg: 6 }}>
            <ChartCard title="Sin datos" type="bar" labels={[]} series={[{ label: 'Nada', data: [] }]} />
          </Grid>
        </Grid>
      </Section>

      <Section title="Calendario">
        <EventCalendar events={events} onSelectEvent={setSelectedEvent} />
        {selectedEvent && (
          <Typography sx={{ mt: 1 }} color="text.secondary">
            Seleccionado: {selectedEvent.title} — {fDateTime(selectedEvent.start)}
          </Typography>
        )}
      </Section>

      <Section title="Datos y estados">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <SubCard title="Detalle (LabelValue)">
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LabelValue label="Nombre" value="María Fernanda Pérez" />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LabelValue label="Teléfono" value={null} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LabelValue label="Saldo" value={fMoneyText('-2500.75')} align="right" />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LabelValue label="Tasa" value={fPercentText('1.85')} align="right" />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LabelValue label="Fecha de corte" value={fDateOnly('2026-09-30')} />
                </Grid>
              </Grid>
            </SubCard>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <SubCard title="Avatares y carga">
              <Stack spacing={2}>
                <Stack direction="row" spacing={1}>
                  <UserAvatar name="María" lastname="Pérez" size="small" showTooltip />
                  <UserAvatar name="Juan" lastname="Gómez" showTooltip />
                  <UserAvatar name="Ana" lastname="Rodríguez" size="large" showTooltip />
                </Stack>
                <Spinner />
                <Spinner size="small" label="Guardando…" />
              </Stack>
            </SubCard>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <SubCard title="Vacío">
              <EmptyState
                title="Todavía no hay registros"
                description="Cuando crees el primero, aparecerá aquí."
                action={
                  <Button variant="contained" color="secondary" sx={{ minHeight: 44 }}>
                    Crear el primero
                  </Button>
                }
              />
            </SubCard>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <SubCard title="Error">
              <ErrorState
                message="La base de datos no está disponible. Intenta en unos minutos."
                onRetry={() => showSuccess('Reintentando…')}
              />
            </SubCard>
          </Grid>
        </Grid>
      </Section>
    </MainCard>
  );
}
