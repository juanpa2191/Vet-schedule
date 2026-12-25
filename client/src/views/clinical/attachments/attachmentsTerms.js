// Textos de los adjuntos (ADR-0020). Los códigos y los límites los define el servidor; aquí solo se leen.
import { TYPE_LABELS } from 'views/clinical/clinicalRecords/clinicalRecordTerms';
import { fDateTime } from 'utils/formatDate';

export const CATEGORY_LABELS = Object.freeze({
  PHOTO: 'Foto clínica',
  LAB: 'Laboratorio',
  IMAGING: 'Imagen diagnóstica',
  DOCUMENT: 'Documento',
  OTHER: 'Otro',
  PET_PHOTO: 'Foto de perfil'
});

/** Las que se eligen al subir (la foto de perfil entra por la ficha de la mascota). */
export const CATEGORY_OPTIONS = Object.freeze(
  ['PHOTO', 'LAB', 'IMAGING', 'DOCUMENT', 'OTHER'].map((value) => ({ value, label: CATEGORY_LABELS[value] }))
);

export const TITLE_MAX = 120;

/** Tipos de registro que reciben adjuntos (ADR-0020, "Frontend"). */
export const ATTACHABLE_RECORD_TYPES = Object.freeze(['CONSULTATION', 'VACCINATION', 'DEWORMING']);

export const PRIVACY_WARNING = 'No subas documentos de identidad ni datos bancarios del propietario.';

/** Lado mayor de las fotos al subir: 2.048 px los adjuntos y 800 px la foto de perfil (decisiones 5 y 9). */
export const ATTACHMENT_PHOTO_SIDE = 2048;
export const PET_PHOTO_SIDE = 800;

/** De qué registro es un adjunto, en la pestaña Archivos de la ficha: "Consulta del 12 dic 2026 10:30". */
export const recordLine = (item) =>
  item.clrId ? `${TYPE_LABELS[item.recordType] ?? 'Registro'} del ${fDateTime(item.recordAttendedAt)}` : 'Sin registro clínico';
