import { lazy } from 'react';
import MinimalLayout from 'layout/MinimalLayout';
import Loadable from 'ui-component/extended/Loadable';
import ErrorBoundary from './ErrorBoundary';

const Login = Loadable(lazy(() => import('views/pages/authentication/Login')));

// Rutas públicas, bajo MinimalLayout.
const AuthenticationRoutes = {
  path: '/',
  element: <MinimalLayout />,
  errorElement: <ErrorBoundary />,
  children: [{ path: 'login', element: <Login />, handle: { title: 'Iniciar sesión' } }]
};

export default AuthenticationRoutes;
