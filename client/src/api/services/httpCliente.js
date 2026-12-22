// Instancia ÚNICA de axios (FRONTEND_STANDARD, regla 3). Nada de axios directo en componentes.
// - Cookies httpOnly (withCredentials): el cliente nunca ve ni guarda tokens (ADR-0001).
// - 401: renueva la sesión una vez, con una sola renovación en vuelo, y reintenta (DEC-002).
// - 503: reintenta una vez con la misma configuración, incluida la Idempotency-Key (DEC-016).
// - 403 no cierra sesión; 409 propaga el body. No muestra toasts: eso lo hace cada pantalla.
import axios from 'axios';

export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

const httpCliente = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' }
});

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout'];
let refreshing = null;

// La renovación va con un objeto vacío, no con null: con el Content-Type JSON de la instancia, axios
// mandaría el texto "null" y express.json (estricto) lo rechaza con 400 antes de leer la cookie, así
// que la sesión terminaba a los 15 minutos (lo encontró el recorrido de e2e/).
export const refreshSession = () => {
  refreshing ??= httpCliente.post('/auth/refresh', {}, { _skipRefresh: true }).finally(() => {
    refreshing = null;
  });
  return refreshing;
};

httpCliente.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    if (!config || !response) return Promise.reject(error);

    if (response.status === 401 && !config._retried && !config._skipRefresh && !NO_REFRESH.some((url) => config.url?.startsWith(url))) {
      config._retried = true;
      try {
        await refreshSession();
        return httpCliente(config);
      } catch (refreshError) {
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        return Promise.reject(refreshError);
      }
    }

    if (response.status === 503 && !config._retried503) {
      config._retried503 = true;
      await new Promise((resolve) => setTimeout(resolve, 800));
      return httpCliente(config);
    }

    return Promise.reject(error);
  }
);

export default httpCliente;
