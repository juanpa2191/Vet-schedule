// Reglas puras de la consulta, sin BD (ADR-0010): campos y sus columnas, rangos de signos vitales,
// examen por sistemas, qué falta para cerrar y qué cambió en una corrección.

export const EXAM_SYSTEMS = Object.freeze([
  "ATTITUDE",
  "LYMPH_NODES",
  "CARDIOVASCULAR",
  "RESPIRATORY",
  "DIGESTIVE",
  "URINARY",
  "REPRODUCTIVE",
  "MUSCULOSKELETAL",
  "NERVOUS",
  "SKIN",
  "EYES",
  "EARS",
]);
export const EXAM_STATUSES = Object.freeze(["NORMAL", "ABNORMAL", "NOT_EVALUATED"]);

export const TEXT_LIMITS = Object.freeze({ reason: 500, mucousMembranes: 100, long: 5000 });

/**
 * Campos de la consulta: nombre en la API, columna y tipo. `decimal` viaja como texto canónico
 * ("4.500") y llega a Prisma como texto; los rangos son los físicamente posibles (ADR-0010).
 */
export const CONSULTATION_FIELDS = Object.freeze([
  { field: "reason", column: "con_reason", type: "text", max: TEXT_LIMITS.reason, label: "El motivo" },
  { field: "anamnesis", column: "con_anamnesis", type: "text", max: TEXT_LIMITS.long, label: "La anamnesis" },
  { field: "weightKg", column: "con_weight_kg", type: "decimal", scale: 3, min: 0, max: 2000, exclusive: true, label: "El peso" },
  { field: "temperatureC", column: "con_temperature_c", type: "decimal", scale: 1, min: 25, max: 45, label: "La temperatura" },
  { field: "heartRate", column: "con_heart_rate", type: "int", min: 10, max: 400, label: "La frecuencia cardiaca" },
  { field: "respiratoryRate", column: "con_respiratory_rate", type: "int", min: 2, max: 200, label: "La frecuencia respiratoria" },
  { field: "crtSeconds", column: "con_crt_seconds", type: "decimal", scale: 1, min: 0, max: 10, label: "El tiempo de llenado capilar" },
  { field: "mucousMembranes", column: "con_mucous_membranes", type: "text", max: TEXT_LIMITS.mucousMembranes, label: "Las mucosas" },
  { field: "bodyCondition", column: "con_body_condition", type: "int", min: 1, max: 9, label: "La condición corporal" },
  { field: "dehydrationPct", column: "con_dehydration_pct", type: "int", min: 0, max: 15, label: "La deshidratación" },
  { field: "presumptiveDiagnosis", column: "con_presumptive_diagnosis", type: "text", max: TEXT_LIMITS.long, label: "El diagnóstico presuntivo" },
  { field: "finalDiagnosis", column: "con_final_diagnosis", type: "text", max: TEXT_LIMITS.long, label: "El diagnóstico final" },
  { field: "diagnosticPlan", column: "con_diagnostic_plan", type: "text", max: TEXT_LIMITS.long, label: "El plan diagnóstico" },
  { field: "therapeuticPlan", column: "con_therapeutic_plan", type: "text", max: TEXT_LIMITS.long, label: "El plan terapéutico" },
  { field: "nextControlDate", column: "con_next_control_date", type: "date", label: "La fecha de próximo control" },
]);

/**
 * Texto decimal con hasta `scale` decimales, dentro del rango (el máximo nunca incluido cuando
 * `exclusive`; el mínimo excluido para el peso). No es dinero: comparar como número es correcto aquí.
 */
export const isValidMeasure = (value, { scale, min, max, exclusive = false }) => {
  const text = String(value ?? "");
  if (!new RegExp(`^\\d{1,4}(\\.\\d{1,${scale}})?$`).test(text)) return false;
  const measure = Number(text);
  return exclusive ? measure > min && measure < max : measure >= min && measure <= max;
};

/** Texto canónico de una medida (Prisma Decimal o texto) con su escala, sin pasar por Number: "4.5" → "4.500". */
export const measureText = (value, scale) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value.toFixed === "function") return value.toFixed(scale);
  const [int, frac = ""] = String(value).split(".");
  return scale > 0 ? `${int.replace(/^0+(?=\d)/, "")}.${frac.padEnd(scale, "0").slice(0, scale)}` : int;
};

const blank = (value) => value === null || value === undefined || String(value).trim() === "";

/** Para cerrar: motivo, peso y al menos un diagnóstico (ADR-0010, decisión 4). Devuelve lo que falta. */
export const closeMissing = (consultation) => [
  ...(blank(consultation.con_reason) ? ["el motivo"] : []),
  ...(blank(consultation.con_weight_kg) ? ["el peso"] : []),
  ...(blank(consultation.con_presumptive_diagnosis) && blank(consultation.con_final_diagnosis) ? ["un diagnóstico (presuntivo o final)"] : []),
];

/** "falta el motivo y el peso" → mensaje para el 400 del cierre. */
export const closeMissingMessage = (missing) => {
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} y ${missing.at(-1)}` : missing[0];
  return `Para cerrar la consulta falta ${list}.`;
};

/** Valor comparable de una columna (texto o null) para saber qué cambió. */
const comparable = (definition, value) => {
  if (value === null || value === undefined || value === "") return null;
  if (definition.type === "decimal") return measureText(value, definition.scale);
  if (definition.type === "date") return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  return String(value);
};

const examText = (exam) => {
  if (!exam) return null;
  return exam.cex_notes ? `${exam.cex_status}: ${exam.cex_notes}` : exam.cex_status;
};

/**
 * Cambios entre la consulta guardada y la nueva (columnas y examen por sistemas), con el formato de
 * la bitácora ({ field, oldValue, newValue }). Un sistema "no evaluado" sin nota cuenta como vacío.
 */
export const consultationChanges = (before, after, examsBefore, examsAfter) => {
  const changes = [];
  for (const definition of CONSULTATION_FIELDS) {
    const oldValue = comparable(definition, before?.[definition.column]);
    const newValue = comparable(definition, after[definition.column]);
    if (oldValue !== newValue) changes.push({ field: definition.column, oldValue, newValue });
  }
  const meaningful = (exam) => exam && (exam.cex_status !== "NOT_EVALUATED" || exam.cex_notes);
  const bySystem = (list) => new Map((list ?? []).filter(meaningful).map((exam) => [exam.cex_system, exam]));
  const oldExams = bySystem(examsBefore);
  const newExams = bySystem(examsAfter);
  for (const system of EXAM_SYSTEMS) {
    const oldValue = examText(oldExams.get(system));
    const newValue = examText(newExams.get(system));
    if (oldValue !== newValue) changes.push({ field: `examen.${system}`, oldValue, newValue });
  }
  return changes;
};
