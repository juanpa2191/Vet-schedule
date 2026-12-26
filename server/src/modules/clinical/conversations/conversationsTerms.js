// Reglas puras de la bandeja de WhatsApp, sin BD (ADR-0023): estados, ventana de 24 horas, plantilla
// "Retomar la conversación", número del contacto en E.164, vista previa, avance de los estados de un
// saliente, tipo de un archivo recibido por su contenido y los textos fijos.
import { detectAttachmentMime } from "../attachments/attachmentsTerms.js";

export const ACCOUNT_STATES = Object.freeze({ ACTIVE: "ACTIVE", DISCONNECTED: "DISCONNECTED", SUSPENDED: "SUSPENDED" });
export const CONVERSATION_STATES = Object.freeze({ OPEN: "OPEN", CLOSED: "CLOSED" });
export const DIRECTIONS = Object.freeze({ IN: "IN", OUT: "OUT" });
export const MESSAGE_TYPES = Object.freeze({ TEXT: "TEXT", IMAGE: "IMAGE", DOCUMENT: "DOCUMENT", AUDIO: "AUDIO", TEMPLATE: "TEMPLATE", UNSUPPORTED: "UNSUPPORTED" });
export const MESSAGE_STATES = Object.freeze({ RECEIVED: "RECEIVED", PENDING: "PENDING", SENT: "SENT", DELIVERED: "DELIVERED", READ: "READ", FAILED: "FAILED" });

/** Pestañas del listado (decisión 9). */
export const TABS = Object.freeze(["open", "unread", "unidentified", "mine", "closed"]);

export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const REPLY_MAX = 4096;
export const PREVIEW_MAX = 200;
export const MESSAGES_PER_CONVERSATION = 200;
export const MEDIA_MAX_BYTES = 16 * 1024 * 1024;
export const RESUME_TEMPLATE_NAME = "retomar_conversacion";

/** Plantilla de utilidad de cada tipo de recordatorio (ADR-0023, decisión 2; se crean en la WABA al conectar). */
export const REMINDER_TEMPLATE_NAMES = Object.freeze({ APPOINTMENT: "recordatorio_cita", VACCINE_DUE: "recordatorio_vacuna", DEWORMING_DUE: "recordatorio_desparasitacion" });

/** Mensajes exactos del desglose (2026-12-26-alta). */
export const MESSAGES = Object.freeze({
  conversationNotFound: "No se encontró la conversación.",
  messageNotFound: "No se encontró el mensaje.",
  noAccount: "La clínica no tiene WhatsApp conectado: conéctalo en Datos de la clínica.",
  windowClosed: "Pasaron más de 24 horas desde el último mensaje del propietario: usa la plantilla para retomar la conversación.",
  templateNoOwner: "Liga la conversación a un propietario para enviarle la plantilla.",
  templateNoConsent: "El propietario no autorizó WhatsApp en su consentimiento de datos.",
  petOfOtherOwner: "La mascota no es del propietario ligado.",
  retryNotFailed: "Solo se reintenta un mensaje que no se envió.",
  simulateOnly: "Solo se pueden simular mensajes con el proveedor simulado.",
  alreadyConnected: "La clínica ya tiene un número de WhatsApp conectado.",
  downloadFailed: "No se pudo descargar el archivo; míralo en el celular.",
  alreadyClosed: "La conversación ya está cerrada.",
  alreadyOpen: "La conversación ya está abierta.",
  ownerMissing: "El propietario no existe.",
  petMissing: "La mascota no existe.",
  userMissing: "El usuario no existe o está inactivo.",
  echoUnsupported: "Mensaje enviado desde el celular; míralo allí.",
  retryReminder: "Este mensaje es un recordatorio: reenvíalo desde Recordatorios.",
});

/** Id del número de la cuenta simulada de una clínica (único en toda la base, como el de Meta). */
export const simulatedPhoneNumberId = (cliId) => `SIM-${cliId}`;

/** wa_id de WhatsApp ("573001234567") → E.164 ("+573001234567"); null si no es un número válido. */
export const waIdToE164 = (waId) => {
  const digits = String(waId ?? "").replace(/^\+/, "");
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
};

/** E.164 → wa_id (sin el "+"), que es como Meta nombra al destinatario. */
export const e164ToWaId = (e164) => String(e164 ?? "").replace(/^\+/, "");

/** Vista previa del listado: espacios colapsados, hasta 200 caracteres. */
export const previewOf = (text) => {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, PREVIEW_MAX) : null;
};

/** ¿La ventana de 24 horas sigue abierta? Desde el último mensaje RECIBIDO del propietario (decisión 7). */
export const isWindowOpen = (lastInboundAt, now = new Date()) =>
  Boolean(lastInboundAt) && now.getTime() - new Date(lastInboundAt).getTime() < WINDOW_MS;

/** Cuándo se cierra la ventana, o null si nunca escribió. */
export const windowEndsAt = (lastInboundAt) => (lastInboundAt ? new Date(new Date(lastInboundAt).getTime() + WINDOW_MS) : null);

/** Primer nombre del propietario para la plantilla. */
export const firstName = (fullName) => String(fullName ?? "").trim().split(/\s+/)[0] || "";

/** Texto de la plantilla de utilidad "Retomar la conversación" (decisión 7). */
export const resumeTemplateText = ({ ownerName, clinicName }) =>
  `Hola ${firstName(ownerName)}, te escribimos de ${clinicName} sobre tu mensaje. Responde este mensaje para seguir hablando.`;

// Avance de un saliente: SENT < DELIVERED < READ. Un estado nunca retrocede; FAILED solo desde PENDING o SENT.
const RANK = Object.freeze({ PENDING: 0, SENT: 1, DELIVERED: 2, READ: 3 });
const PROVIDER_STATUS = Object.freeze({ sent: "SENT", delivered: "DELIVERED", read: "READ", failed: "FAILED" });

/**
 * Estado nuevo de un saliente ante un `statuses[].status` de Meta, o null si no cambia (repetido, más
 * atrasado que el actual o desconocido). Un estado que llega antes que la respuesta del envío se guarda
 * igual: se queda el más avanzado.
 */
export const nextOutboundState = (current, providerStatus) => {
  const target = PROVIDER_STATUS[String(providerStatus ?? "").toLowerCase()];
  if (!target || !(current in RANK)) return null;
  if (target === MESSAGE_STATES.FAILED) return RANK[current] <= RANK.SENT ? target : null;
  return RANK[target] > RANK[current] ? target : null;
};

/** Estado de un saliente que el proveedor aceptó: DELIVERED si ya confirma la entrega (el simulado), si no SENT. */
export const acceptedState = (result) => (result?.state === MESSAGE_STATES.DELIVERED ? MESSAGE_STATES.DELIVERED : MESSAGE_STATES.SENT);

/** Estados desde los que `target` es un avance (para la actualización condicionada). */
export const statesBefore = (target) => {
  if (target === MESSAGE_STATES.FAILED) return [MESSAGE_STATES.PENDING, MESSAGE_STATES.SENT];
  return Object.keys(RANK).filter((state) => RANK[state] < RANK[target]);
};

// Archivos recibidos (decisión 5): fotos, PDF y notas de voz, reconocidos por el contenido.
export const AUDIO_MIMES = Object.freeze(["audio/ogg", "audio/mpeg", "audio/aac", "audio/mp4"]);
const ALLOWED_BY_TYPE = Object.freeze({
  IMAGE: ["image/jpeg", "image/png", "image/webp"],
  DOCUMENT: ["application/pdf"],
  AUDIO: AUDIO_MIMES,
});

const at = (buffer, offset, text) => [...text].every((char, index) => buffer[offset + index] === char.charCodeAt(0));

/** Audio por la cabecera: OGG ("OggS"), M4A ("ftyp" en el byte 4), MP3 (ID3 o sincronía) y AAC (ADTS). */
export const detectAudioMime = (buffer) => {
  if (!buffer || buffer.length < 4) return null;
  if (at(buffer, 0, "OggS")) return "audio/ogg";
  if (buffer.length >= 12 && at(buffer, 4, "ftyp")) return "audio/mp4";
  if (at(buffer, 0, "ID3")) return "audio/mpeg";
  if (buffer[0] === 0xff && (buffer[1] & 0xf6) === 0xf0) return "audio/aac";
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0 && (buffer[1] & 0x06) !== 0) return "audio/mpeg";
  return null;
};

/** Tipo del archivo por su contenido: los de los adjuntos (JPEG, PNG, WebP, PDF) o un audio. */
export const detectMediaMime = (buffer) => detectAttachmentMime(buffer) ?? detectAudioMime(buffer);

/** ¿El archivo sirve para un mensaje de ese tipo? (una "foto" que es un PDF, no). */
export const isAllowedMedia = (type, mime) => Boolean(mime) && (ALLOWED_BY_TYPE[type] ?? []).includes(mime);

const UNSUPPORTED_KIND = Object.freeze({ video: "un video", sticker: "un sticker", location: "una ubicación", contacts: "un contacto" });

/** Aviso de un mensaje que la app no muestra (video, sticker, ubicación, contactos y otros). */
export const unsupportedText = (waType) =>
  `El propietario envió ${UNSUPPORTED_KIND[waType] ?? "un mensaje que la app no muestra"}; míralo en el celular.`;

/** Tipo de la app para un `messages[].type` de Meta. */
export const messageTypeOf = (waType) =>
  ({ text: MESSAGE_TYPES.TEXT, image: MESSAGE_TYPES.IMAGE, document: MESSAGE_TYPES.DOCUMENT, audio: MESSAGE_TYPES.AUDIO })[waType] ?? MESSAGE_TYPES.UNSUPPORTED;

/** Error corto para guardar (cms_error, 300 caracteres). */
export const shortError = (message) => String(message ?? "Error desconocido.").slice(0, 300);

/** Hora del mensaje en WhatsApp (segundos Unix en texto) o, si no sirve, ahora. */
export const providerTime = (timestamp, now = new Date()) => {
  const seconds = Number(timestamp);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : now;
};
