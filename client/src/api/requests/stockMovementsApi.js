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
// Carga del inventario inicial desde Excel (fase 11, bloque C): plantilla, vista previa y confirmación.
export const getImportTemplateAPI = () => httpCliente.get(`${BASE}/import_template`, { responseType: 'blob' });
export const previewImportAPI = (file) => httpCliente.post(`${BASE}/preview_import`, { file });
export const confirmImportAPI = (file, fileName, idempotencyKey) =>
  httpCliente.post(`${BASE}/confirm_import`, { file, fileName }, idempotencyConfig(idempotencyKey));
