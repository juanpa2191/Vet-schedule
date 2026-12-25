// Una función por endpoint de /api/clinical/reminders (ADR-0018): configuración, prueba, revisión,
// listado, avisos de una cita o de una mascota, fallidos recientes, reenviar y no enviar.
import httpCliente from 'api/services/httpCliente';

const BASE = '/clinical/reminders';

export const getReminderSettingsAPI = () => httpCliente.get(`${BASE}/get_settings`);
export const saveReminderSettingsAPI = (params) => httpCliente.put(`${BASE}/save_settings`, params);
export const sendTestReminderAPI = (channel) => httpCliente.post(`${BASE}/send_test`, { channel });
export const runRemindersNowAPI = () => httpCliente.post(`${BASE}/run_now`, {});
export const paginationRemindersAPI = (params) => httpCliente.post(`${BASE}/pagination_reminders`, params);
export const listSourceRemindersAPI = (params) => httpCliente.get(`${BASE}/list_source_reminders`, { params });
export const getRecentFailedRemindersAPI = () => httpCliente.get(`${BASE}/recent_failed`);
export const resendReminderAPI = (remId) => httpCliente.put(`${BASE}/resend_reminder`, { remId });
export const skipReminderAPI = (remId) => httpCliente.put(`${BASE}/skip_reminder`, { remId });
