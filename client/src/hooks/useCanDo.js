// canDo (FRONTEND_STANDARD, regla 5): permisos en la UI son experiencia de uso; el servidor decide.
// Se pasa la ruta del permiso en el catálogo ('security.users.create'), nunca un id escrito a mano:
// el cliente no tiene copia de las constantes del servidor (regla 6).
import { useCallback } from 'react';
import useAuth from './useAuth';

export const permissionId = (catalog, path) => path.split('.').reduce((node, key) => node?.[key], catalog);

export default function useCanDo() {
  const { permissionsCatalog, hasPermission } = useAuth();
  return useCallback(
    (path) => {
      const perId = permissionsCatalog ? permissionId(permissionsCatalog, path) : undefined;
      return perId != null && hasPermission(perId);
    },
    [permissionsCatalog, hasPermission]
  );
}
