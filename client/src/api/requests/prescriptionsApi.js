// Una función por endpoint de /api/clinical/prescriptions (ADR-0012). Sin eliminar: un error se anula
// desde la historia (clinicalRecordsApi). El PDF llega como archivo (blob).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/prescriptions';

export const getPrescriptionAPI = (clrId) => httpCliente.get(`${BASE}/get_prescription`, { params: { clrId } });
export const savePrescriptionAPI = (params, idempotencyKey) =>
  httpCliente.post(`${BASE}/save_prescription`, params, idempotencyConfig(idempotencyKey));
export const closePrescriptionAPI = (clrId, idempotencyKey) =>
  httpCliente.put(`${BASE}/close_prescription`, { clrId }, idempotencyConfig(idempotencyKey));
export const correctPrescriptionAPI = (params, idempotencyKey) =>
  httpCliente.put(`${BASE}/correct_prescription`, params, idempotencyConfig(idempotencyKey));
export const getPrescriptionPdfAPI = (clrId) =>
  httpCliente.get(`${BASE}/get_prescription_pdf`, { params: { clrId }, responseType: 'blob' });
export const getPrescriptionOriginsAPI = (petId) => httpCliente.get(`${BASE}/get_prescription_origins`, { params: { petId } });
