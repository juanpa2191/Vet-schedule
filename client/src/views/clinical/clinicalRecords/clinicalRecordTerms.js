// Textos de la historia clínica (ADR-0009). Los códigos los define el servidor.
import { CONSULTATION_FIELD_LABELS, examChangeText } from 'views/clinical/consultations/consultationTerms';
import { VACCINATION_FIELD_LABELS } from 'views/clinical/vaccinations/vaccinationTerms';
import { DEWORMING_FIELD_LABELS, ROUTE_LABELS, TYPE_LABELS as DEWORMING_TYPE_LABELS } from 'views/clinical/dewormings/dewormingTerms';
import { itemFieldLabel, PRESCRIPTION_FIELD_LABELS } from 'views/clinical/prescriptions/prescriptionTerms';
import { fDateOnly, fDateTime } from 'utils/formatDate';

export const TYPE_LABELS = { CONSULTATION: 'Consulta', VACCINATION: 'Vacunación', PRESCRIPTION: 'Fórmula médica', DEWORMING: 'Desparasitación' };

export const STATE_LABELS = { OPEN: 'En elaboración', CLOSED: 'Cerrado', VOIDED: 'Anulado' };

export const STATE_COLORS = { OPEN: 'warning', CLOSED: 'success', VOIDED: 'default' };

export const ACTION_LABELS = {
  CREATE: 'Creado',
  EDIT: 'Editado',
  CLOSE: 'Cerrado',
  CORRECT: 'Corregido',
  VOID: 'Anulado',
  ATTACH: 'Adjunto agregado',
  DETACH: 'Adjunto anulado'
};

export const REASON_MIN = 10;
export const REASON_MAX = 500;

// Nombres legibles de los campos que aparecen en "qué cambió". Los subtipos agregan los suyos.
const FIELD_LABELS = {
  clr_type: 'Tipo',
  clr_state: 'Estado',
  clr_attended_at: 'Fecha de atención',
  pet_id: 'Mascota',
  use_id_vet: 'Veterinario responsable',
  motivo: 'Motivo del cambio',
  adjunto: 'Adjunto',
  ...CONSULTATION_FIELD_LABELS,
  ...VACCINATION_FIELD_LABELS,
  ...DEWORMING_FIELD_LABELS,
  ...PRESCRIPTION_FIELD_LABELS
};

export const fieldLabel = (field) => FIELD_LABELS[field] ?? itemFieldLabel(field) ?? field;

/**
 * El valor como se lee. `kind` y `text` vienen del servidor (historial legible): una referencia trae su
 * nombre en `text`; una fecha se formatea aquí. Los estados y tipos van con su nombre, el resto tal cual.
 */
export const changeValue = (field, value, { kind, text } = {}) => {
  if (value === null || value === undefined || value === '') return '—';
  if (kind === 'reference') return text ?? '(no disponible)';
  if (kind === 'datetime') return fDateTime(value) || value;
  if (kind === 'date') return fDateOnly(value) || value;
  if (field === 'clr_state') return STATE_LABELS[value] ?? value;
  if (field === 'clr_type') return TYPE_LABELS[value] ?? value;
  if (field === 'dwm_type') return DEWORMING_TYPE_LABELS[value] ?? value;
  if (field === 'dwm_route') return ROUTE_LABELS[value] ?? value;
  if (String(field).startsWith('examen.')) return examChangeText(value);
  return value;
};

/** Antes (`old`) o después (`new`) de un cambio del historial, como se lee. */
export const changeSide = (change, side) =>
  side === 'old'
    ? changeValue(change.field, change.oldValue, { kind: change.kind, text: change.oldText })
    : changeValue(change.field, change.newValue, { kind: change.kind, text: change.newText });
