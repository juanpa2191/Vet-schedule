// Una función por endpoint de /api/inventory/stockMovements (ADR-0016): entradas, salidas, ajustes e historial.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/inventory/stockMovements';

export const paginationMovementsAPI = (params) => httpCliente.post(`${BASE}/pagination_movements`, params);
export const paginationEntriesAPI = (params) => httpCliente.post(`${BASE}/pagination_entries`, params);
export const getEntryAPI = (senId) => httpCliente.get(`${BASE}/get_entry`, { params: { senId } });
export const createEntryAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_entry`, params, idempotencyConfig(idempotencyKey));
export const voidEntryAPI = (senId, reason, idempotencyKey) => httpCliente.put(`${BASE}/void_entry`, { senId, reason }, idempotencyConfig(idempotencyKey));
export const createExitAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_exit`, params, idempotencyConfig(idempotencyKey));
export const createAdjustmentAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_adjustment`, params, idempotencyConfig(idempotencyKey));
