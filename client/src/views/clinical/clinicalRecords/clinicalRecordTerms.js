// Textos de la historia clínica (ADR-0009). Los códigos los define el servidor.
import { CONSULTATION_FIELD_LABELS, examChangeText } from 'views/clinical/consultations/consultationTerms';
import { VACCINATION_FIELD_LABELS } from 'views/clinical/vaccinations/vaccinationTerms';
import { itemFieldLabel, PRESCRIPTION_FIELD_LABELS } from 'views/clinical/prescriptions/prescriptionTerms';

export const TYPE_LABELS = { CONSULTATION: 'Consulta', VACCINATION: 'Vacunación', PRESCRIPTION: 'Fórmula médica' };

export const STATE_LABELS = { OPEN: 'En elaboración', CLOSED: 'Cerrado', VOIDED: 'Anulado' };

export const STATE_COLORS = { OPEN: 'warning', CLOSED: 'success', VOIDED: 'default' };

export const ACTION_LABELS = { CREATE: 'Creado', EDIT: 'Editado', CLOSE: 'Cerrado', CORRECT: 'Corregido', VOID: 'Anulado' };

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
  ...CONSULTATION_FIELD_LABELS,
  ...VACCINATION_FIELD_LABELS,
  ...PRESCRIPTION_FIELD_LABELS
};

export const fieldLabel = (field) => FIELD_LABELS[field] ?? itemFieldLabel(field) ?? field;

/** El valor como se lee: los estados y tipos con su nombre, el resto tal cual. */
export const changeValue = (field, value) => {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'clr_state') return STATE_LABELS[value] ?? value;
  if (field === 'clr_type') return TYPE_LABELS[value] ?? value;
  if (String(field).startsWith('examen.')) return examChangeText(value);
  return value;
};
