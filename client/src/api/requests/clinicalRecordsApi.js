// Una función por endpoint de /api/clinical/clinicalRecords (ADR-0009). La historia no se borra: no hay
// eliminar ni cambiar estado.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/clinicalRecords';

export const paginationClinicalRecordsAPI = (params) => httpCliente.post(`${BASE}/pagination_clinical_records`, params);
export const getClinicalRecordAPI = (clrId) => httpCliente.get(`${BASE}/get_clinical_record`, { params: { clrId } });
export const getMyOpenClinicalRecordsAPI = () => httpCliente.get(`${BASE}/get_my_open_clinical_records`);
export const voidClinicalRecordAPI = (clrId, reason, idempotencyKey) =>
  httpCliente.put(`${BASE}/void_clinical_record`, { clrId, reason }, idempotencyConfig(idempotencyKey));
export const getVetsSelectAPI = () => httpCliente.get(`${BASE}/get_vets_select`);
