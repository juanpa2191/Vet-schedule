// Una función por endpoint de /api/clinical/schedules (ADR-0019): horario de la clínica, cierres,
// horario y ausencias de cada veterinario, horas libres para agendar, festivos y citas por revisar.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/schedules';

export const getClinicHoursAPI = () => httpCliente.get(`${BASE}/get_clinic_hours`);
export const saveClinicHoursAPI = (hours) => httpCliente.put(`${BASE}/save_clinic_hours`, { hours });
export const listClosuresAPI = (from) => httpCliente.get(`${BASE}/list_closures`, { params: from ? { from } : {} });
export const createClosureAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_closure`, params, idempotencyConfig(idempotencyKey));
export const deleteClosureAPI = (cclId) => httpCliente.put(`${BASE}/delete_closure`, { cclId });
export const getVetScheduleAPI = (vetId) => httpCliente.get(`${BASE}/get_vet_schedule`, { params: { vetId } });
export const saveVetHoursAPI = (vetId, hours) => httpCliente.put(`${BASE}/save_vet_hours`, { vetId, hours });
export const createAbsenceAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_absence`, params, idempotencyConfig(idempotencyKey));
export const deleteAbsenceAPI = (vabId) => httpCliente.put(`${BASE}/delete_absence`, { vabId });
export const listFreeSlotsAPI = (params) => httpCliente.get(`${BASE}/list_free_slots`, { params });
export const listOutOfScheduleAPI = () => httpCliente.get(`${BASE}/list_out_of_schedule`);
export const getHolidaysAPI = (year) => httpCliente.get(`${BASE}/get_holidays`, { params: year ? { year } : {} });
