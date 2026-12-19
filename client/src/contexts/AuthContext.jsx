// Sesión del cliente (ADR-0001, ADR-0003). La cookie es httpOnly: al montar se pregunta siempre al
// servidor (verify_token). `initializing` no baja hasta tener usuario Y catálogo de permisos, para
// que ningún canDo decida con el catálogo a medio cargar (FRONTEND_STANDARD, regla 5).
import PropTypes from 'prop-types';
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from '@mui/material/styles';
import { loginAPI, logoutAPI, updateThemeModeAPI, verifyTokenAPI } from 'api/requests/authApi';
import { getPermissionsCatalogAPI } from 'api/requests/permissionsApi';
import { SESSION_EXPIRED_EVENT } from 'api/services/httpCliente';
import { showError } from 'services/ToastService';

export const AuthContext = createContext(null);

const EMPTY = { user: null, permissions: new Set(), permissionsCatalog: null };

export function AuthProvider({ children }) {
  const { setMode } = useColorScheme();
  const [initializing, setInitializing] = useState(true);
  const [session, setSession] = useState(EMPTY);

  const loadSession = useCallback(async () => {
    try {
      const [{ data }, { data: catalog }] = await Promise.all([verifyTokenAPI(), getPermissionsCatalogAPI()]);
      setSession({ user: data.user, permissions: new Set(data.permissions), permissionsCatalog: catalog, themeMode: data.themeMode });
      setMode(data.themeMode === 'dark' ? 'dark' : 'light');
      return true;
    } catch {
      setSession(EMPTY);
      setMode('light');
      return false;
    } finally {
      setInitializing(false);
    }
  }, [setMode]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Si la renovación falla en cualquier petición, la sesión terminó.
  useEffect(() => {
    const onExpired = () => setSession(EMPTY);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const login = useCallback(
    async (email, password) => {
      await loginAPI(email, password);
      setInitializing(true);
      return loadSession();
    },
    [loadSession]
  );

  const logout = useCallback(async () => {
    try {
      await logoutAPI();
    } finally {
      setSession(EMPTY);
      setMode('light');
    }
  }, [setMode]);

  /** El botón cambia el tema de inmediato y lo guarda en segundo plano; si falla, vuelve y avisa (DEC-029). */
  const changeThemeMode = useCallback(
    async (mode) => {
      const previous = session.themeMode ?? 'light';
      setMode(mode);
      setSession((s) => ({ ...s, themeMode: mode }));
      try {
        await updateThemeModeAPI(mode);
      } catch (err) {
        setMode(previous);
        setSession((s) => ({ ...s, themeMode: previous }));
        showError(err.response?.data?.message || 'No se pudo guardar el tema.');
      }
    },
    [session.themeMode, setMode]
  );

  const hasPermission = useCallback((perId) => Number.isInteger(perId) && session.permissions.has(perId), [session.permissions]);

  const value = useMemo(
    () => ({
      initializing,
      isLoggedIn: Boolean(session.user),
      user: session.user,
      permissionsCatalog: session.permissionsCatalog,
      themeMode: session.themeMode ?? 'light',
      hasPermission,
      login,
      logout,
      reloadSession: loadSession,
      changeThemeMode
    }),
    [initializing, session, hasPermission, login, logout, loadSession, changeThemeMode]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

AuthProvider.propTypes = { children: PropTypes.node };
