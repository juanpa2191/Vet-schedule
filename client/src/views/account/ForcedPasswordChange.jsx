// Contraseña temporal (ADR-0015, decisión 4): mientras la sesión diga mustChangePassword, el servidor
// rechaza las rutas de negocio con 403. El layout muestra este diálogo, que no se puede cerrar, y al
// cambiarla refresca la sesión: la bandera baja y la app sigue.
import useAuth from 'hooks/useAuth';
import ChangePasswordDialog from './ChangePasswordDialog';

const noop = () => {};

export default function ForcedPasswordChange() {
  const { user, reloadSession } = useAuth();
  return <ChangePasswordDialog open={Boolean(user?.mustChangePassword)} forced onClose={noop} onChanged={reloadSession} />;
}
