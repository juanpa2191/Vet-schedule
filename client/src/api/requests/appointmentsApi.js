// Una función por endpoint de /api/clinical/appointments (ADR-0013 y la sala de espera, ADR-0022). Sin
// eliminar: una cita se cancela.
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

// Sala de espera (ADR-0022).
export const listWaitingRoomAPI = (params) => httpCliente.get(`${BASE}/list_waiting_room`, { params });
export const checkInAppointmentAPI = (aptId, idempotencyKey, urgent = false) =>
  httpCliente.put(`${BASE}/check_in_appointment`, { aptId, ...(urgent ? { urgent: true } : {}) }, idempotencyConfig(idempotencyKey));
export const undoCheckInAppointmentAPI = (aptId, idempotencyKey) =>
  httpCliente.put(`${BASE}/undo_check_in_appointment`, { aptId }, idempotencyConfig(idempotencyKey));
export const setUrgentAppointmentAPI = (aptId, urgent, idempotencyKey) =>
  httpCliente.put(`${BASE}/set_urgent_appointment`, { aptId, urgent }, idempotencyConfig(idempotencyKey));
/** Llegó sin cita: { petId, vetId, type, reason, urgent }. */
export const walkInAppointmentAPI = (params, idempotencyKey) =>
  httpCliente.post(`${BASE}/walk_in_appointment`, params, idempotencyConfig(idempotencyKey));
