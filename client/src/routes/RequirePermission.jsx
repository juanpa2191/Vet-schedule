// Página que exige un permiso (ruta del catálogo, p. ej. 'security.users.view'), o cualquiera de una
// lista. Es experiencia de uso: el servidor responde 403 de todos modos (FRONTEND_STANDARD, regla 1).
import PropTypes from 'prop-types';
import useCanDo from 'hooks/useCanDo';
import Forbidden from 'views/pages/errors/Forbidden';

export default function RequirePermission({ permission, children }) {
  const canDo = useCanDo();
  const allowed = Array.isArray(permission) ? permission.some((item) => canDo(item)) : canDo(permission);
  return allowed ? children : <Forbidden />;
}

RequirePermission.propTypes = { permission: PropTypes.oneOfType([PropTypes.string, PropTypes.arrayOf(PropTypes.string)]).isRequired, children: PropTypes.node };
