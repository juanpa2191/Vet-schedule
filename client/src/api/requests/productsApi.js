// Una función por endpoint de /api/inventory/products (ADR-0016). La clínica sale de la sesión (DEC-005).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/inventory/products';

export const paginationProductsAPI = (params) => httpCliente.post(`${BASE}/pagination_products`, params);
export const getProductAPI = (prdId) => httpCliente.get(`${BASE}/get_product`, { params: { prdId } });
export const getProductsSelectAPI = (search, includeId) =>
  httpCliente.get(`${BASE}/get_products_select`, { params: { ...(search ? { search } : {}), ...(includeId ? { includeId } : {}) } });
export const getInventoryAlertsAPI = () => httpCliente.get(`${BASE}/get_inventory_alerts`);
export const saveProductAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_product`, params, idempotencyConfig(idempotencyKey));
export const changeProductStatusAPI = (prdId, staId) => httpCliente.put(`${BASE}/change_product_status`, { prdId, staId });

/** Lo que MasterPage necesita para listar y cambiar estado (DEC-021). Un producto no se elimina: se inactiva. */
export const productsListApi = Object.freeze({
  pagination: paginationProductsAPI,
  changeStatus: changeProductStatusAPI,
  remove: () => Promise.reject(new Error('Un producto no se elimina: se inactiva.'))
});
