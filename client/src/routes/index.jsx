import { createBrowserRouter } from 'react-router-dom';
import AuthenticationRoutes from './AuthenticationRoutes';
import MainRoutes from './MainRoutes';

// La base pública puede venir sin barra final: se normaliza (FRONTEND_STANDARD, "Rutas y menú").
const trimSlashes = (value) => value.split('/').filter(Boolean).join('/');
const basename = `/${trimSlashes(import.meta.env.BASE_URL || '/')}`;

const router = createBrowserRouter([AuthenticationRoutes, MainRoutes], { basename });

export default router;
