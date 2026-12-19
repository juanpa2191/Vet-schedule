// Una función por endpoint de /api/clinical/owners (ADR-0007). La clínica sale de la sesión (DEC-005).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/owners';

export const paginationOwnersAPI = (params) => httpCliente.post(`${BASE}/pagination_owners`, params);
export const getOwnerAPI = (ownId) => httpCliente.get(`${BASE}/get_owner`, { params: { ownId } });
export const getOwnersSelectAPI = (search, includeId) =>
  httpCliente.get(`${BASE}/get_owners_select`, { params: { ...(search ? { search } : {}), ...(includeId ? { includeId } : {}) } });
export const saveOwnerAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_owner`, params, idempotencyConfig(idempotencyKey));
export const saveConsentAPI = (params) => httpCliente.post(`${BASE}/save_consent`, params);
export const revokeConsentAPI = (ownId, reason) => httpCliente.put(`${BASE}/revoke_consent`, { ownId, reason });
export const changeStatusOwnerAPI = (ownId, staId) => httpCliente.put(`${BASE}/change_status_owner`, { ownId, staId });
export const deleteOwnerAPI = (ownId) => httpCliente.put(`${BASE}/delete_owner`, { ownId });

/** Lo que MasterPage necesita para listar, cambiar estado y eliminar (DEC-021). */
export const ownersListApi = Object.freeze({
  pagination: paginationOwnersAPI,
  changeStatus: changeStatusOwnerAPI,
  remove: deleteOwnerAPI
});
