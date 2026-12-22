// Una función por endpoint de /api/platform/clinics (ADR-0015, decisión 4): clínicas clientes que
// gestiona el administrador de la plataforma.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/platform/clinics';

export const paginationClinicsAPI = (params) => httpCliente.post(`${BASE}/pagination_clinics`, params);
export const getClinicAPI = (cliId) => httpCliente.get(`${BASE}/get_clinic`, { params: { cliId } });
/** La respuesta trae la contraseña temporal del primer administrador solo la primera vez. */
export const createClinicAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_clinic`, params, idempotencyConfig(idempotencyKey));
export const updateClinicAPI = (params) => httpCliente.put(`${BASE}/update_clinic`, params);
export const changeStatusClinicAPI = (cliId, staId) => httpCliente.put(`${BASE}/change_status_clinic`, { cliId, staId });
