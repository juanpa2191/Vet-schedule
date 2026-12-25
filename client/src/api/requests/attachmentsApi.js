// Una función por endpoint de /api/clinical/attachments (ADR-0020). La subida es multipart con el archivo
// en el campo `file` y el encabezado Idempotency-Key obligatorio; sin editar ni eliminar: un error se
// anula con motivo. Los archivos se piden con la sesión como Blob (nunca hay URL pública).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/attachments';

/**
 * Configuración de una subida multipart con su clave. El Content-Type multipart evita que axios convierta
 * el FormData en JSON (la instancia manda JSON por defecto); el navegador pone el boundary.
 */
export const multipartConfig = (idempotencyKey) => ({
  headers: { 'Content-Type': 'multipart/form-data', ...idempotencyConfig(idempotencyKey).headers }
});

/** Los campos de texto van antes del archivo; los vacíos no se mandan. */
export const toFormData = (fields, file) => {
  const form = new FormData();
  Object.entries(fields).forEach(([name, value]) => {
    if (value !== null && value !== undefined && value !== '') form.append(name, value);
  });
  form.append('file', file, file.name);
  return form;
};

/** `{ file, petId, clrId?, category, title?, takenOn? }` → 201 `{ message, attId }`. */
export const uploadAttachmentAPI = ({ file, ...fields }, idempotencyKey) =>
  httpCliente.post(`${BASE}/upload_attachment`, toFormData(fields, file), multipartConfig(idempotencyKey));
/** `{ petId, clrId?, category?, includeVoided?, page?, limit? }` → `{ results, total, page, limit, totalPages }`. */
export const listAttachmentsAPI = (params) => httpCliente.get(`${BASE}/list_attachments`, { params });
export const getAttachmentFileAPI = (attId, { download = false } = {}) =>
  httpCliente.get(`${BASE}/get_attachment_file`, { params: { attId, ...(download ? { download: true } : {}) }, responseType: 'blob' });
export const voidAttachmentAPI = (attId, reason) => httpCliente.put(`${BASE}/void_attachment`, { attId, reason });
