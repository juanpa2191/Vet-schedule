// Una función por endpoint de /api/clinical/appointments (ADR-0013). Sin eliminar: una cita se cancela.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/appointments';

export const getAppointmentsAPI = (params) => httpCliente.get(`${BASE}/get_appointments`, { params });
export const getAppointmentAPI = (aptId) => httpCliente.get(`${BASE}/get_appointment`, { params: { aptId } });
export const getPetUpcomingAppointmentsAPI = (petId) => httpCliente.get(`${BASE}/get_pet_upcoming_appointments`, { params: { petId } });
export const saveAppointmentAPI = (params, idempotencyKey) =>
  httpCliente.post(`${BASE}/save_appointment`, params, idempotencyConfig(idempotencyKey));
export const confirmAppointmentAPI = (aptId, idempotencyKey) =>
  httpCliente.put(`${BASE}/confirm_appointment`, { aptId }, idempotencyConfig(idempotencyKey));
export const markNoShowAppointmentAPI = (aptId, idempotencyKey) =>
  httpCliente.put(`${BASE}/mark_no_show_appointment`, { aptId }, idempotencyConfig(idempotencyKey));
export const cancelAppointmentAPI = (aptId, reason, idempotencyKey) =>
  httpCliente.put(`${BASE}/cancel_appointment`, { aptId, reason }, idempotencyConfig(idempotencyKey));
/** Atender: con `vaccination` crea la vacunación, con `deworming` la desparasitación; sin ninguna, una consulta. */
export const attendAppointmentAPI = (aptId, vaccination, idempotencyKey, deworming = null) =>
  httpCliente.put(
    `${BASE}/attend_appointment`,
    { aptId, ...(vaccination ? { vaccination } : {}), ...(deworming ? { deworming } : {}) },
    idempotencyConfig(idempotencyKey)
  );
