// Reglas puras de los adjuntos, sin BD (ADR-0020): tipo por el contenido, límites, categorías, motivo
// de anulación, nombre limpio para descargar y la línea del historial del registro.
import { detectImageMime } from "../../security/users/usersTerms.js";

export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const ATTACHMENTS_PER_RECORD = 20;
export const TITLE_MAX = 120;
export const VOID_REASON_MIN = 3;
export const VOID_REASON_MAX = 300;

export const ATTACHMENT_STATES = Object.freeze({ ACTIVE: "ACTIVE", VOIDED: "VOIDED" });

/** Categorías que se suben desde la galería; PET_PHOTO solo entra por `save_pet_photo`. */
export const UPLOAD_CATEGORIES = Object.freeze(["PHOTO", "LAB", "IMAGING", "DOCUMENT", "OTHER"]);
export const PET_PHOTO_CATEGORY = "PET_PHOTO";

export const PDF_MIME = "application/pdf";
export const IMAGE_MIMES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);

export const MESSAGES = Object.freeze({
  type: "Solo se aceptan fotos (JPEG, PNG, WebP) o PDF.",
  imageType: "La foto debe ser JPEG, PNG o WebP.",
  size: "El archivo pesa más de 10 MB.",
  empty: "Adjunta un archivo.",
  recordFull: `Este registro ya tiene ${ATTACHMENTS_PER_RECORD} adjuntos.`,
  recordVoided: "No se puede adjuntar a un registro anulado.",
  recordOtherPet: "El registro clínico no es de esta mascota.",
  unavailable: "Archivo no disponible.",
  alreadyVoided: "El adjunto ya estaba anulado.",
  photoReplaced: "Reemplazada por una foto nueva.",
});

const startsWith = (buffer, bytes, offset = 0) => bytes.every((byte, index) => buffer[offset + index] === byte);
const ascii = (text) => [...text].map((char) => char.charCodeAt(0));

/**
 * Tipo del archivo por su cabecera, nunca por la extensión ni por lo que diga el navegador: JPEG y PNG
 * como la firma (`detectImageMime`), WebP (`RIFF····WEBP`) y PDF (`%PDF-`). Otro contenido, null.
 */
export const detectAttachmentMime = (buffer) => {
  if (!buffer || buffer.length < 5) return null;
  const image = detectImageMime(buffer);
  if (image) return image;
  if (buffer.length >= 12 && startsWith(buffer, ascii("RIFF")) && startsWith(buffer, ascii("WEBP"), 8)) return "image/webp";
  if (startsWith(buffer, ascii("%PDF-"))) return PDF_MIME;
  return null;
};

export const isImageMime = (mime) => IMAGE_MIMES.includes(mime);

/** Motivo de anulación: de 3 a 300 caracteres sin contar los espacios de los extremos. */
export const isValidVoidReason = (reason) => {
  const length = String(reason ?? "").trim().length;
  return length >= VOID_REASON_MIN && length <= VOID_REASON_MAX;
};

// Las notas de voz son de la bandeja de WhatsApp (ADR-0023), que entrega sus archivos con estos mismos encabezados.
const EXTENSIONS = Object.freeze({
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  [PDF_MIME]: "pdf",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/aac": "aac",
  "audio/mp4": "m4a",
});

/**
 * Nombre original que se guarda para mostrar: sin carpeta, sin caracteres de control ni separadores de
 * ruta, de hasta 255 caracteres. Vacío → "archivo".
 */
export const cleanOriginalName = (name) => {
  const base = String(name ?? "").split(/[/\\]/).pop();
  const cleaned = base
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}"<>:|?*]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || "archivo").slice(0, 255);
};

/**
 * Encabezado Content-Disposition con el nombre limpio: `filename` en ASCII (lo que no es ASCII, "_") y
 * `filename*=UTF-8''` con el nombre completo. La extensión sale del tipo guardado, no del nombre.
 */
export const contentDisposition = ({ originalName, mime, download }) => {
  const extension = EXTENSIONS[mime] ?? "bin";
  const stem = cleanOriginalName(originalName).replace(/\.[A-Za-z0-9]{1,5}$/, "") || "archivo";
  const fileName = `${stem.slice(0, 150)}.${extension}`;
  const asciiName = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/[\\"%;]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${download ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encoded}`;
};

/** Encabezados de toda respuesta que entrega un archivo subido (ADR-0020, decisión 10). */
export const fileResponseHeaders = ({ mime, size, originalName, download }) => ({
  "Content-Type": mime,
  ...(size ? { "Content-Length": String(size) } : {}),
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
  "Content-Disposition": contentDisposition({ originalName, mime, download }),
  "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
  "Cross-Origin-Resource-Policy": "same-origin",
});

/**
 * Línea del historial del registro cuando entra (ATTACH) o se anula (DETACH, con motivo) un adjunto: el
 * estado del registro no cambia.
 */
export const attachmentHistoryRow = (action, record, ctx, reason = null) => ({
  crh_action: action,
  crh_state_from: record.clr_state,
  crh_state_to: record.clr_state,
  crh_reason: action === "DETACH" ? String(reason).trim() : null,
  crh_operation_id: ctx.operationId,
  crh_create_by: ctx.useId,
});

/** Texto corto del adjunto para la bitácora del registro: su título o, si no tiene, el nombre del archivo. */
export const attachmentLabel = ({ att_title: title, att_original_name: originalName }) => title || originalName;
