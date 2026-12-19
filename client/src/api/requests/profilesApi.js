// Una función por endpoint de /api/security/profiles (CRUD_STANDARD, paso 7).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/security/profiles';

export const paginationProfilesAPI = (params) => httpCliente.post(`${BASE}/pagination_profiles`, params);
export const getProfileAPI = (proId) => httpCliente.get(`${BASE}/get_profile`, { params: { proId } });
export const getProfilesSelectAPI = (includeId) => httpCliente.get(`${BASE}/get_profiles_select`, { params: { includeId } });
export const saveProfileAPI = (params, idempotencyKey) =>
  httpCliente.post(`${BASE}/save_profile`, params, idempotencyConfig(idempotencyKey));
export const changeStatusProfileAPI = (proId, staId) => httpCliente.put(`${BASE}/change_status_profile`, { proId, staId });
export const deleteProfileAPI = (proId) => httpCliente.put(`${BASE}/delete_profile`, { proId });
