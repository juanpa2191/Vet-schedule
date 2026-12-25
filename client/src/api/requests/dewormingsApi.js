// Una función por endpoint de /api/clinical/dewormings (ADR-0021). Sin eliminar: un error se anula
// desde la historia (clinicalRecordsApi).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/dewormings';

export const getDewormingAPI = (clrId) => httpCliente.get(`${BASE}/get_deworming`, { params: { clrId } });
export const saveDewormingAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_deworming`, params, idempotencyConfig(idempotencyKey));
export const closeDewormingAPI = (clrId, idempotencyKey) => httpCliente.put(`${BASE}/close_deworming`, { clrId }, idempotencyConfig(idempotencyKey));
export const correctDewormingAPI = (params, idempotencyKey) => httpCliente.put(`${BASE}/correct_deworming`, params, idempotencyConfig(idempotencyKey));
/** Próxima fecha sugerida por tipo con los días de la clínica: { days, nextDate }. */
export const previewDewormingNextDateAPI = (type, attendedAt) =>
  httpCliente.get(`${BASE}/preview_next_date`, { params: { type, ...(attendedAt ? { attendedAt } : {}) } });
/** Lotes con existencias de los medicamentos del inventario, el que vence primero arriba. */
export const getDewormingLotsAPI = (attendedAt) => httpCliente.get(`${BASE}/get_deworming_lots`, { params: attendedAt ? { attendedAt } : {} });
export const getPetDewormingsAPI = (petId) => httpCliente.get(`${BASE}/get_pet_dewormings`, { params: { petId } });
