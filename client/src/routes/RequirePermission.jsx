// Página que exige un permiso (ruta del catálogo, p. ej. 'security.users.view'). Es experiencia de
// uso: el servidor responde 403 de todos modos (FRONTEND_STANDARD, regla 1).
import PropTypes from 'prop-types';
import useCanDo from 'hooks/useCanDo';
import Forbidden from 'views/pages/errors/Forbidden';

export default function RequirePermission({ permission, children }) {
  const canDo = useCanDo();
  return canDo(permission) ? children : <Forbidden />;
}

RequirePermission.propTypes = { permission: PropTypes.string.isRequired, children: PropTypes.node };
