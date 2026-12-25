// Textos de los recordatorios (ADR-0018). Qué se envía, por dónde y cuándo lo decide el servidor.
import { fDateOnly, fDateTime } from 'utils/formatDate';

export const STATE_OPTIONS = [
  { value: 'PENDING', label: 'Pendiente' },
  { value: 'SENT', label: 'Enviado' },
  { value: 'FAILED', label: 'Fallido' },
  { value: 'SKIPPED', label: 'Sin enviar' },
  { value: 'CANCELLED', label: 'Cancelado' }
];
export const STATE_LABELS = Object.fromEntries(STATE_OPTIONS.map((option) => [option.value, option.label]));
export const STATE_COLORS = { PENDING: 'info', SENT: 'success', FAILED: 'error', SKIPPED: 'default', CANCELLED: 'default' };

export const TYPE_OPTIONS = [
  { value: 'APPOINTMENT', label: 'Cita' },
  { value: 'VACCINE_DUE', label: 'Próxima vacuna' },
  { value: 'DEWORMING_DUE', label: 'Desparasitación' }
];
export const TYPE_LABELS = Object.fromEntries(TYPE_OPTIONS.map((option) => [option.value, option.label]));

export const CHANNEL_OPTIONS = [
  { value: 'EMAIL', label: 'Correo' },
  { value: 'WHATSAPP', label: 'WhatsApp' }
];
export const CHANNEL_LABELS = Object.fromEntries(CHANNEL_OPTIONS.map((option) => [option.value, option.label]));

/** "Recordatorio enviado por WhatsApp el 28 dic 2026 09:00", "No se envió: …", "Sale el …". */
export const reminderStatusText = (reminder) => {
  const WHAT = {
    VACCINE_DUE: `Recordatorio de la vacuna del ${fDateOnly(reminder.targetAt)}`,
    DEWORMING_DUE: `Recordatorio de la desparasitación del ${fDateOnly(reminder.targetAt)}`
  };
  const what = WHAT[reminder.type] ?? 'Recordatorio de la cita';
  if (reminder.state === 'SENT') return `${what}: enviado por ${CHANNEL_LABELS[reminder.channel]} el ${fDateTime(reminder.sentAt)}`;
  if (reminder.state === 'PENDING') return `${what}: sale el ${fDateTime(reminder.scheduledAt)}`;
  if (reminder.state === 'FAILED') return `${what}: no se pudo enviar (${reminder.lastError ?? 'error del servicio'})`;
  return `${what}: no se envió. ${reminder.reason ?? ''}`.trim();
};
