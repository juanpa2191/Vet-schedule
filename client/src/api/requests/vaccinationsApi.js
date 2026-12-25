// Una función por endpoint de /api/clinical/vaccinations (ADR-0011). Sin eliminar: un error se anula
// desde la historia (clinicalRecordsApi).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/vaccinations';

export const getVaccinationAPI = (clrId) => httpCliente.get(`${BASE}/get_vaccination`, { params: { clrId } });
export const saveVaccinationAPI = (params, idempotencyKey) =>
  httpCliente.post(`${BASE}/save_vaccination`, params, idempotencyConfig(idempotencyKey));
export const closeVaccinationAPI = (clrId, idempotencyKey) =>
  httpCliente.put(`${BASE}/close_vaccination`, { clrId }, idempotencyConfig(idempotencyKey));
export const correctVaccinationAPI = (params, idempotencyKey) =>
  httpCliente.put(`${BASE}/correct_vaccination`, params, idempotencyConfig(idempotencyKey));
export const previewNextDoseAPI = (vaccineId, attendedAt) =>
  httpCliente.get(`${BASE}/preview_next_dose`, { params: { vaccineId, ...(attendedAt ? { attendedAt } : {}) } });
export const getPetVaccinationsAPI = (petId) => httpCliente.get(`${BASE}/get_pet_vaccinations`, { params: { petId } });
/** Lotes del inventario para una vacuna del catálogo (ADR-0016): { required, lots }. */
export const getVaccinationLotsAPI = (vaccineId, attendedAt) =>
  httpCliente.get(`${BASE}/get_vaccination_lots`, { params: { vaccineId, ...(attendedAt ? { attendedAt } : {}) } });
/** Carnet de vacunas y desparasitación en PDF (ADR-0011, decisión 6): llega como Blob para descargar. */
export const getVaccinationCardPdfAPI = (petId) =>
  httpCliente.get(`${BASE}/get_vaccination_card_pdf`, { params: { petId }, responseType: 'blob' });
