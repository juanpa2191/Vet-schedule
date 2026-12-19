// Las seis llamadas estándar de un catálogo (DEC-021), contraparte de createMasterRouter (DEC-020).
// Cada catálogo las expone desde su api/requests/<módulo>Api.js; ninguna pantalla arma la URL.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

export const createMasterApi = (base, { entity, plural, idField }) =>
  Object.freeze({
    pagination: (params) => httpCliente.post(`${base}/pagination_${plural}`, params),
    get: (id) => httpCliente.get(`${base}/get_${entity}`, { params: { [idField]: id } }),
    select: (params = {}) => httpCliente.get(`${base}/get_${plural}_select`, { params }),
    save: (params, idempotencyKey) => httpCliente.post(`${base}/save_${entity}`, params, idempotencyConfig(idempotencyKey)),
    changeStatus: (id, staId) => httpCliente.put(`${base}/change_status_${entity}`, { [idField]: id, staId }),
    remove: (id) => httpCliente.put(`${base}/delete_${entity}`, { [idField]: id })
  });
