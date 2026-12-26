// Una función por endpoint de /api/clinical/conversations (ADR-0023): bandeja de WhatsApp de la clínica.
// Enviar un mensaje y la plantilla llevan el encabezado Idempotency-Key obligatorio; los archivos de los
// mensajes se piden con la sesión como Blob (nunca hay URL pública). La clínica sale de la sesión.
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/conversations';

/** `{ tab?, search?, first, rows }` → `{ results, total, page, limit, totalPages, counts }`. */
export const paginationConversationsAPI = (params) => httpCliente.post(`${BASE}/pagination_conversations`, params);
/** La conversación con `windowEndsAt`, `resumeTemplate` y los últimos 200 mensajes; abrirla la marca leída. */
export const getConversationAPI = (cnvId) => httpCliente.get(`${BASE}/get_conversation`, { params: { cnvId } });
export const getUnreadConversationsCountAPI = () => httpCliente.get(`${BASE}/unread_count`);
/** `{ ownId }` o `{ petId }` → `{ cnvId | null }`. */
export const findConversationAPI = (params) => httpCliente.get(`${BASE}/find_conversation`, { params });
export const getMessageFileAPI = (cmsId, { download = false } = {}) =>
  httpCliente.get(`${BASE}/message_file`, { params: { cmsId, ...(download ? { download: true } : {}) }, responseType: 'blob' });
export const getAssigneesSelectAPI = () => httpCliente.get(`${BASE}/get_assignees_select`);
export const sendMessageAPI = ({ cnvId, text }, idempotencyKey) =>
  httpCliente.post(`${BASE}/send_message`, { cnvId, text }, idempotencyConfig(idempotencyKey));
export const retryMessageAPI = (cmsId) => httpCliente.put(`${BASE}/retry_message`, { cmsId });
export const sendResumeTemplateAPI = (cnvId, idempotencyKey) =>
  httpCliente.post(`${BASE}/send_resume_template`, { cnvId }, idempotencyConfig(idempotencyKey));
/** Solo con la cuenta simulada y fuera de producción: `{ from, name?, text }` → `{ message, cnvId }`. */
export const simulateInboundAPI = (params) => httpCliente.post(`${BASE}/simulate_inbound`, params);
/** `ownId: null` quita el propietario (y la mascota). */
export const linkConversationAPI = ({ cnvId, ownId, petId }) => httpCliente.put(`${BASE}/link_conversation`, { cnvId, ownId, petId });
/** `useId: null` quita la asignación. */
export const assignConversationAPI = (cnvId, useId) => httpCliente.put(`${BASE}/assign_conversation`, { cnvId, useId });
export const closeConversationAPI = (cnvId) => httpCliente.put(`${BASE}/close_conversation`, { cnvId });
export const reopenConversationAPI = (cnvId) => httpCliente.put(`${BASE}/reopen_conversation`, { cnvId });
export const getWhatsappAccountAPI = () => httpCliente.get(`${BASE}/get_account`);
export const connectWhatsappAccountAPI = (params) => httpCliente.post(`${BASE}/connect_account`, params);
export const disconnectWhatsappAccountAPI = () => httpCliente.put(`${BASE}/disconnect_account`, {});
