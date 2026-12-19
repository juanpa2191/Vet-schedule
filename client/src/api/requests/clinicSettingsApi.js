// Una función por endpoint de /api/admin/clinicSettings (ADR-0005). La clínica sale de la sesión: no viaja id.
import httpCliente from 'api/services/httpCliente';

const BASE = '/admin/clinicSettings';

export const getClinicSettingsAPI = () => httpCliente.get(`${BASE}/get_clinic_settings`);
export const saveClinicSettingsAPI = (params) => httpCliente.put(`${BASE}/save_clinic_settings`, params);
