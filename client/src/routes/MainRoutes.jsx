// Rutas protegidas: hijas lazy bajo PrivateRoute y MainLayout. El path de cada página es el mismo
// pag_url de tbl_pages (CRUD_STANDARD, paso 7); el sidebar sale de la BD, no de aquí.
import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import MainLayout from 'layout/MainLayout';
import Loadable from 'ui-component/extended/Loadable';
import NotFound from 'views/pages/errors/NotFound';
import ErrorBoundary from './ErrorBoundary';
import PrivateRoute from './PrivateRoute';
import RequirePermission from './RequirePermission';

const DashboardPage = Loadable(lazy(() => import('views/dashboard/DashboardPage')));
const UserPage = Loadable(lazy(() => import('views/security/users/UserPage')));
const ProfilePage = Loadable(lazy(() => import('views/security/profiles/ProfilePage')));
const ClinicSettingsPage = Loadable(lazy(() => import('views/admin/clinicSettings/ClinicSettingsPage')));
const SpeciesPage = Loadable(lazy(() => import('views/admin/species/SpeciesPage')));
const BreedsPage = Loadable(lazy(() => import('views/admin/breeds/BreedsPage')));
const VaccinesPage = Loadable(lazy(() => import('views/admin/vaccines/VaccinesPage')));
const OwnersPage = Loadable(lazy(() => import('views/clinical/owners/OwnersPage')));
const PetsPage = Loadable(lazy(() => import('views/clinical/pets/PetsPage')));
const AppointmentsPage = Loadable(lazy(() => import('views/clinical/appointments/AppointmentsPage')));
const WaitingRoomPage = Loadable(lazy(() => import('views/clinical/appointments/WaitingRoomPage')));
const SchedulesPage = Loadable(lazy(() => import('views/clinical/schedules/SchedulesPage')));
const RemindersPage = Loadable(lazy(() => import('views/clinical/reminders/RemindersPage')));
const ConversationsPage = Loadable(lazy(() => import('views/clinical/conversations/ConversationsPage')));
const ProductsPage = Loadable(lazy(() => import('views/inventory/products/ProductsPage')));
const EntriesPage = Loadable(lazy(() => import('views/inventory/entries/EntriesPage')));
const MovementsPage = Loadable(lazy(() => import('views/inventory/movements/MovementsPage')));
const ClinicPage = Loadable(lazy(() => import('views/platform/clinics/ClinicPage')));
const ServicesPage = Loadable(lazy(() => import('views/admin/services/ServicesPage')));
const MunicipalitiesPage = Loadable(lazy(() => import('views/admin/municipalities/MunicipalitiesPage')));
const CashSessionsPage = Loadable(lazy(() => import('views/billing/cashSessions/CashSessionsPage')));
const SalesPage = Loadable(lazy(() => import('views/billing/sales/SalesPage')));
const BillingSettingsPage = Loadable(lazy(() => import('views/billing/billingSettings/BillingSettingsPage')));

const guarded = (permission, element) => <RequirePermission permission={permission}>{element}</RequirePermission>;

// Muestra de componentes: solo en desarrollo (npm run dev). En el build, import.meta.env.DEV es
// false y la ruta y su código no se incluyen.
const ComponentsPage = import.meta.env.DEV ? Loadable(lazy(() => import('views/dev/components/ComponentsPage'))) : null;
const devRoutes = ComponentsPage ? [{ path: 'dev/components', element: <ComponentsPage />, handle: { title: 'Componentes' } }] : [];

const MainRoutes = {
  path: '/',
  element: (
    <PrivateRoute>
      <MainLayout />
    </PrivateRoute>
  ),
  errorElement: <ErrorBoundary />,
  children: [
    { index: true, element: <Navigate to="/dashboard" replace /> },
    { path: 'dashboard', element: guarded('app.dashboard.view', <DashboardPage />), handle: { title: 'Inicio' } },
    { path: 'security/users', element: guarded('security.users.view', <UserPage />), handle: { title: 'Usuarios' } },
    { path: 'security/profiles', element: guarded('security.profiles.view', <ProfilePage />), handle: { title: 'Perfiles' } },
    {
      path: 'admin/clinicSettings',
      element: guarded('admin.clinicSettings.view', <ClinicSettingsPage />),
      handle: { title: 'Datos de la clínica' }
    },
    { path: 'admin/species', element: guarded('admin.species.view', <SpeciesPage />), handle: { title: 'Especies' } },
    { path: 'admin/breeds', element: guarded('admin.breeds.view', <BreedsPage />), handle: { title: 'Razas' } },
    { path: 'admin/vaccines', element: guarded('admin.vaccines.view', <VaccinesPage />), handle: { title: 'Vacunas' } },
    { path: 'clinical/owners', element: guarded('clinical.owners.view', <OwnersPage />), handle: { title: 'Propietarios' } },
    { path: 'clinical/pets', element: guarded('clinical.pets.view', <PetsPage />), handle: { title: 'Mascotas' } },
    { path: 'clinical/appointments', element: guarded('clinical.appointments.view', <AppointmentsPage />), handle: { title: 'Agenda' } },
    { path: 'clinical/waitingRoom', element: guarded('clinical.appointments.view', <WaitingRoomPage />), handle: { title: 'Sala de espera' } },
    { path: 'clinical/schedules', element: guarded('clinical.schedules.view', <SchedulesPage />), handle: { title: 'Horarios' } },
    { path: 'clinical/reminders', element: guarded('clinical.reminders.view', <RemindersPage />), handle: { title: 'Recordatorios' } },
    { path: 'clinical/conversations', element: guarded('clinical.conversations.view', <ConversationsPage />), handle: { title: 'WhatsApp' } },
    { path: 'inventory/products', element: guarded('inventory.products.view', <ProductsPage />), handle: { title: 'Productos' } },
    { path: 'inventory/entries', element: guarded('inventory.movements.view', <EntriesPage />), handle: { title: 'Entradas' } },
    { path: 'inventory/movements', element: guarded('inventory.movements.view', <MovementsPage />), handle: { title: 'Movimientos' } },
    { path: 'admin/services', element: guarded('admin.services.view', <ServicesPage />), handle: { title: 'Servicios' } },
    { path: 'admin/municipalities', element: guarded('admin.municipalities.view', <MunicipalitiesPage />), handle: { title: 'Municipios' } },
    { path: 'billing/cashSessions', element: guarded(['billing.cash.operate', 'billing.cash.manage'], <CashSessionsPage />), handle: { title: 'Caja' } },
    { path: 'billing/sales', element: guarded('billing.sales.view', <SalesPage />), handle: { title: 'Ventas' } },
    { path: 'billing/billingSettings', element: guarded('billing.settings.view', <BillingSettingsPage />), handle: { title: 'Facturación' } },
    { path: 'platform/clinics', element: guarded('platform.clinics.view', <ClinicPage />), handle: { title: 'Clínicas' } },
    ...devRoutes,
    { path: '*', element: <NotFound />, handle: { title: 'Página no encontrada' } }
  ]
};

export default MainRoutes;
