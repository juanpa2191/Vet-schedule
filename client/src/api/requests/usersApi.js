// Una función por endpoint de /api/security/users. Nunca se envía quién hace la petición (DEC-005).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/security/users';

export const paginationUsersAPI = (params) => httpCliente.post(`${BASE}/pagination_users`, params);
export const getUserAPI = (useId) => httpCliente.get(`${BASE}/get_user`, { params: { useId } });
export const saveUserAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_user`, params, idempotencyConfig(idempotencyKey));
export const changeStatusUserAPI = (useId, staId) => httpCliente.put(`${BASE}/change_status_user`, { useId, staId });
export const deleteUserAPI = (useId) => httpCliente.put(`${BASE}/delete_user`, { useId });
export const getUserSignatureAPI = (useId) => httpCliente.get(`${BASE}/get_user_signature`, { params: { useId } });
export const saveUserSignatureAPI = (useId, image) => httpCliente.put(`${BASE}/save_user_signature`, { useId, image });
