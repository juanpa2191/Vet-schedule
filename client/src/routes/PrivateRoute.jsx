// Ruta protegida: espera a que la sesión termine de cargar (usuario + catálogo) y, sin sesión,
// manda al login recordando a dónde iba.
import PropTypes from 'prop-types';
import { Navigate, useLocation } from 'react-router-dom';
import useAuth from 'hooks/useAuth';
import Loader from 'ui-component/extended/Loader';

export default function PrivateRoute({ children }) {
  const { initializing, isLoggedIn } = useAuth();
  const location = useLocation();
  if (initializing) return <Loader />;
  if (!isLoggedIn) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

PrivateRoute.propTypes = { children: PropTypes.node };
