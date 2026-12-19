import httpCliente from 'api/services/httpCliente';

const BASE = '/security/permissions';

export const getPermissionsCatalogAPI = () => httpCliente.get(`${BASE}/get_catalog`);
export const getProfilePermissionsAPI = (proId) => httpCliente.get(`${BASE}/get_profile_permissions`, { params: { proId } });
export const saveProfilePermissionsAPI = (proId, perIds) => httpCliente.put(`${BASE}/save_profile_permissions`, { proId, perIds });
export const getUserPermissionsAPI = (useId) => httpCliente.get(`${BASE}/get_user_permissions`, { params: { useId } });
export const saveUserPermissionsAPI = (useId, perIds) => httpCliente.put(`${BASE}/save_user_permissions`, { useId, perIds });
