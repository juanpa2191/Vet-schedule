// Textos de la consulta (ADR-0010). Los códigos y los rangos los valida el servidor.
export const EXAM_SYSTEM_LABELS = {
  ATTITUDE: 'Actitud',
  LYMPH_NODES: 'Linfonodos',
  CARDIOVASCULAR: 'Cardiovascular',
  RESPIRATORY: 'Respiratorio',
  DIGESTIVE: 'Digestivo',
  URINARY: 'Urinario',
  REPRODUCTIVE: 'Reproductivo',
  MUSCULOSKELETAL: 'Musculoesquelético',
  NERVOUS: 'Nervioso',
  SKIN: 'Piel y anexos',
  EYES: 'Ojos',
  EARS: 'Oídos'
};

export const EXAM_SYSTEMS = Object.keys(EXAM_SYSTEM_LABELS);

export const EXAM_STATUS_OPTIONS = [
  { value: 'NORMAL', label: 'Normal' },
  { value: 'ABNORMAL', label: 'Anormal' },
  { value: 'NOT_EVALUATED', label: 'No evaluado' }
];

export const CONSULTATION_FIELD_LABELS = {
  con_reason: 'Motivo',
  con_anamnesis: 'Anamnesis',
  con_weight_kg: 'Peso (kg)',
  con_temperature_c: 'Temperatura (°C)',
  con_heart_rate: 'Frecuencia cardiaca',
  con_respiratory_rate: 'Frecuencia respiratoria',
  con_crt_seconds: 'Llenado capilar (s)',
  con_mucous_membranes: 'Mucosas',
  con_body_condition: 'Condición corporal',
  con_dehydration_pct: 'Deshidratación (%)',
  con_presumptive_diagnosis: 'Diagnóstico presuntivo',
  con_final_diagnosis: 'Diagnóstico final',
  con_diagnostic_plan: 'Plan diagnóstico',
  con_therapeutic_plan: 'Plan terapéutico',
  con_next_control_date: 'Próximo control',
  ...Object.fromEntries(Object.entries(EXAM_SYSTEM_LABELS).map(([system, label]) => [`examen.${system}`, `Examen: ${label}`]))
};

const STATUS_TEXT = { NORMAL: 'Normal', ABNORMAL: 'Anormal', NOT_EVALUATED: 'No evaluado' };

/** "ABNORMAL: Alopecia" de la bitácora → "Anormal: Alopecia". */
export const examChangeText = (value) => {
  if (!value) return value;
  const [status, ...notes] = String(value).split(': ');
  return [STATUS_TEXT[status] ?? status, ...notes].join(': ');
};

/** Formulario vacío y desde lo que devuelve el servidor (los doce sistemas, siempre). */
export const EMPTY_CONSULTATION = {
  reason: '',
  anamnesis: '',
  weightKg: '',
  temperatureC: '',
  heartRate: null,
  respiratoryRate: null,
  crtSeconds: '',
  mucousMembranes: '',
  bodyCondition: null,
  dehydrationPct: null,
  presumptiveDiagnosis: '',
  finalDiagnosis: '',
  diagnosticPlan: '',
  therapeuticPlan: '',
  nextControlDate: null,
  exams: EXAM_SYSTEMS.map((system) => ({ system, status: 'NOT_EVALUATED', notes: '' }))
};

export const consultationToForm = (consultation) => ({
  ...EMPTY_CONSULTATION,
  ...Object.fromEntries(
    Object.keys(EMPTY_CONSULTATION)
      .filter((key) => key !== 'exams')
      .map((key) => [key, consultation[key] ?? EMPTY_CONSULTATION[key]])
  ),
  exams: EXAM_SYSTEMS.map((system) => {
    const exam = consultation.exams?.find((item) => item.system === system);
    return { system, status: exam?.status ?? 'NOT_EVALUATED', notes: exam?.notes ?? '' };
  })
});
