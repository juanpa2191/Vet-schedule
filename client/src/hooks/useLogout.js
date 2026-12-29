// Cerrar sesión y volver al login. Lo usan el menú de la cuenta (encabezado) y el pie del menú izquierdo.
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from 'hooks/useAuth';

export default function useLogout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return useCallback(async () => {
    await logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);
}
