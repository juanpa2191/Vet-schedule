// Textos y reglas de presentación de la bandeja de WhatsApp (ADR-0023). Lo que decide el negocio (la
// ventana de 24 horas, si sale la plantilla) lo calcula el servidor; aquí solo se muestra.
import { format, isSameDay, isValid, parseISO } from 'date-fns';
import { fDateTime } from 'utils/formatDate';

/** Refresco (decisión 9): la conversación abierta, el listado y el contador del menú. */
export const CONVERSATION_REFRESH_MS = 10_000;
export const LIST_REFRESH_MS = 30_000;
export const UNREAD_REFRESH_MS = 60_000;
export const PAGE_SIZE = 20;
export const REPLY_MAX = 4096;

/** Aviso entre pantallas: algo cambió los no leídos (abrir una conversación); el menú se actualiza. */
export const UNREAD_CHANGED_EVENT = 'conversations:unread-changed';
export const notifyUnreadChanged = () => window.dispatchEvent(new Event(UNREAD_CHANGED_EVENT));

/** Pestañas del listado, en el orden de la pantalla. */
export const CONVERSATION_TABS = Object.freeze([
  { value: 'open', label: 'Abiertas' },
  { value: 'unread', label: 'Sin leer' },
  { value: 'unidentified', label: 'Sin identificar' },
  { value: 'mine', label: 'Asignadas a mí' },
  { value: 'closed', label: 'Cerradas' }
]);

export const TAB_EMPTY = Object.freeze({
  open: 'No hay conversaciones abiertas.',
  unread: 'No hay mensajes sin leer.',
  unidentified: 'Todas las conversaciones están ligadas a un propietario.',
  mine: 'No tienes conversaciones asignadas.',
  closed: 'No hay conversaciones cerradas.'
});

/** Estado de un mensaje saliente: texto y si es un error. Los entrantes no muestran estado. */
export const OUT_STATE_LABELS = Object.freeze({
  PENDING: 'Enviando',
  SENT: 'Enviado',
  DELIVERED: 'Entregado',
  READ: 'Leído',
  FAILED: 'No se envió'
});

export const ACCOUNT_STATE_LABELS = Object.freeze({ ACTIVE: 'Conectado', DISCONNECTED: 'Sin conectar', SUSPENDED: 'Suspendido' });
export const ACCOUNT_STATE_COLORS = Object.freeze({ ACTIVE: 'success', DISCONNECTED: 'default', SUSPENDED: 'warning' });

export const WINDOW_CLOSED_TEXT = 'Pasaron más de 24 horas desde el último mensaje';
export const NO_ACCOUNT_TEXT = 'La clínica no tiene WhatsApp conectado.';
export const DISCONNECT_CONFIRM_TEXT = 'Al desconectar, la clínica deja de recibir y enviar WhatsApp. Las conversaciones se conservan.';

/** Nombre a mostrar: el propietario ligado, el nombre de WhatsApp o el número. */
export const conversationTitle = (cnv) => cnv?.ownerName || cnv?.contactName || cnv?.contact || 'Conversación';

/** Hora de un mensaje o del último mensaje: solo la hora si es de hoy; si no, fecha y hora. */
export const messageTime = (value, now = new Date()) => {
  if (!value) return '';
  const date = value instanceof Date ? value : parseISO(String(value));
  if (!isValid(date)) return '';
  return isSameDay(date, now) ? format(date, 'HH:mm') : fDateTime(date);
};

/** Quién envió un saliente: el celular de la clínica, un recordatorio o la persona del equipo. */
export const outboundAuthor = (message) => {
  if (message.fromPhone) return 'Desde el celular';
  if (message.remId) return 'Recordatorio';
  return message.authorName || null;
};

export const isPdf = (file) => file?.mime === 'application/pdf';
