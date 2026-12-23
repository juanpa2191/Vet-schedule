// Una función por endpoint de /api/billing/sales, /creditNotes y /electronicDocuments (ADR-0017).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/billing/sales';

export const paginationSalesAPI = (params) => httpCliente.post(`${BASE}/pagination_sales`, params);
export const getSaleAPI = (salId) => httpCliente.get(`${BASE}/get_sale`, { params: { salId } });
export const getReceiptPdfAPI = (salId) => httpCliente.get(`${BASE}/get_receipt_pdf`, { params: { salId }, responseType: 'blob' });
export const getPendingChargesAPI = (params) => httpCliente.get(`${BASE}/pending_charges`, { params });
export const saveSaleAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_sale`, params, idempotencyConfig(idempotencyKey));
export const discardSaleAPI = (salId, reason) => httpCliente.put(`${BASE}/discard_sale`, { salId, reason });
export const confirmSaleAPI = (params, idempotencyKey) => httpCliente.put(`${BASE}/confirm_sale`, params, idempotencyConfig(idempotencyKey));
export const createCreditNoteAPI = (params, idempotencyKey) => httpCliente.post('/billing/creditNotes/create_credit_note', params, idempotencyConfig(idempotencyKey));
export const resendDocumentAPI = (edcId) => httpCliente.put('/billing/electronicDocuments/resend_document', { edcId });
export const getDocumentAlertsAPI = () => httpCliente.get('/billing/electronicDocuments/get_document_alerts');
