// Solo fallos de render y el 404 de rutas (ERROR_HANDLING_STANDARD, "Cliente"). Los errores de la
// API se muestran en cada pantalla con showError. Nunca muestra el stack en producción.
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import NotFound from 'views/pages/errors/NotFound';
import ErrorPage from 'views/pages/errors/ErrorPage';

export default function ErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;

  // Despliegue nuevo con una pestaña vieja: el chunk ya no existe. Se recarga una sola vez.
  if (/Failed to fetch dynamically imported module|Importing a module script failed/.test(String(error?.message))) {
    if (!sessionStorage.getItem('chunk-reload')) {
      sessionStorage.setItem('chunk-reload', '1');
      window.location.reload();
      return null;
    }
  }
  sessionStorage.removeItem('chunk-reload');
  return <ErrorPage detail={import.meta.env.DEV ? String(error?.stack || error?.message || error) : undefined} />;
}
