// Una función por endpoint de /api/billing/billingSettings (ADR-0017): datos fiscales, modo, proveedor y numeraciones.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/billing/billingSettings';

export const getBillingSettingsAPI = () => httpCliente.get(`${BASE}/get_billing_settings`);
export const saveBillingSettingsAPI = (params) => httpCliente.put(`${BASE}/save_billing_settings`, params);
export const saveProviderCredentialsAPI = (credentials) => httpCliente.put(`${BASE}/save_provider_credentials`, { credentials });
export const testProviderConnectionAPI = () => httpCliente.post(`${BASE}/test_provider_connection`);
export const createResolutionAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/create_resolution`, params, idempotencyConfig(idempotencyKey));
