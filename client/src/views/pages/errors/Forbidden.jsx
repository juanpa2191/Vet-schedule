import StatusPage from './StatusPage';

export default function Forbidden() {
  return <StatusPage code="403" title="Sin acceso" message="Tu perfil no tiene permiso para ver esta página. Pídelo a un administrador." />;
}
