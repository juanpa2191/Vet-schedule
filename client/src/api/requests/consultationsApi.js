// Una función por endpoint de /api/clinical/consultations (ADR-0010). Sin eliminar: un error se anula
// desde la historia (clinicalRecordsApi).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/consultations';

export const getConsultationAPI = (clrId) => httpCliente.get(`${BASE}/get_consultation`, { params: { clrId } });
export const saveConsultationAPI = (params, idempotencyKey) =>
  httpCliente.post(`${BASE}/save_consultation`, params, idempotencyConfig(idempotencyKey));
// Con `control` ({ start, end?, vetId? }), el cierre agenda la cita del próximo control (ADR-0010, decisión 5).
export const closeConsultationAPI = (clrId, idempotencyKey, control) =>
  httpCliente.put(`${BASE}/close_consultation`, { clrId, ...(control ? { control } : {}) }, idempotencyConfig(idempotencyKey));
export const correctConsultationAPI = (params, idempotencyKey) =>
  httpCliente.put(`${BASE}/correct_consultation`, params, idempotencyConfig(idempotencyKey));
export const getPetWeightHistoryAPI = (petId) => httpCliente.get(`${BASE}/get_pet_weight_history`, { params: { petId } });
