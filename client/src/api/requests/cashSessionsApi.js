// Una función por endpoint de /api/billing/cashSessions (ADR-0017): turno de caja, movimientos y cierre.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/billing/cashSessions';

export const getMyCashSessionAPI = () => httpCliente.get(`${BASE}/get_my_cash_session`);
export const paginationCashSessionsAPI = (params) => httpCliente.post(`${BASE}/pagination_cash_sessions`, params);
export const getCashSessionAPI = (cshId) => httpCliente.get(`${BASE}/get_cash_session`, { params: { cshId } });
export const getCashSessionPdfAPI = (cshId) => httpCliente.get(`${BASE}/get_cash_session_pdf`, { params: { cshId }, responseType: 'blob' });
export const openCashSessionAPI = (openingAmount, idempotencyKey) =>
  httpCliente.post(`${BASE}/open_cash_session`, { openingAmount }, idempotencyConfig(idempotencyKey));
export const createCashMovementAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_cash_movement`, params, idempotencyConfig(idempotencyKey));
export const closeCashSessionAPI = (params, idempotencyKey) => httpCliente.put(`${BASE}/close_cash_session`, params, idempotencyConfig(idempotencyKey));
