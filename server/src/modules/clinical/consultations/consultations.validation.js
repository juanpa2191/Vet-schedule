// Validación de la consulta (ADR-0010, "Validaciones"): rangos de signos vitales, topes de texto y el
// examen por sistemas. Lo que depende de la BD (fecha de atención, estado, responsable) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { CONSULTATION_FIELDS, EXAM_STATUSES, EXAM_SYSTEMS, isValidMeasure } from "./consultationsTerms.js";
import { isValidReason, REASON_MAX, REASON_MIN } from "../clinicalRecords/clinicalRecordsTerms.js";
import { consultationControlRules } from "../appointments/appointments.validation.js";

const optional = (field) => body(field).optional({ values: "null" });

const fieldRule = (definition) => {
  const { field, label } = definition;
  if (definition.type === "text") {
    return optional(field).isString().withMessage(`${label} debe ser texto.`).trim().isLength({ max: definition.max }).withMessage(`${label} admite hasta ${definition.max} caracteres.`);
  }
  if (definition.type === "decimal") {
    return optional(field)
      .customSanitizer((value) => (value === "" ? null : value))
      .custom((value) => value === null || isValidMeasure(value, definition))
      .withMessage(`${label} está fuera del rango posible (${definition.exclusive ? "más de " : ""}${definition.min} a ${definition.max}).`);
  }
  if (definition.type === "int") {
    return optional(field)
      .customSanitizer((value) => (value === "" ? null : value))
      .custom((value) => value === null || (Number.isInteger(Number(value)) && Number(value) >= definition.min && Number(value) <= definition.max))
      .withMessage(`${label} va de ${definition.min} a ${definition.max}.`)
      .customSanitizer((value) => (value === null ? null : Number(value)));
  }
  return optional(field).customSanitizer((value) => (value === "" ? null : value)).custom((value) => value === null || isDateOnly(value)).withMessage(`${label} no es válida.`);
};

const examRules = [
  body("exams").optional({ values: "null" }).isArray({ max: EXAM_SYSTEMS.length }).withMessage("El examen por sistemas debe ser una lista."),
  body("exams.*.system").isIn(EXAM_SYSTEMS).withMessage("Sistema del examen inválido."),
  body("exams.*.status").isIn(EXAM_STATUSES).withMessage("Estado del examen inválido."),
  body("exams.*.notes").optional({ values: "null" }).isString().trim().isLength({ max: 500 }).withMessage("La observación admite hasta 500 caracteres."),
  body("exams").custom((exams) => {
    const systems = (exams ?? []).map((exam) => exam.system);
    if (new Set(systems).size !== systems.length) throw new Error("Un sistema aparece dos veces en el examen.");
    return true;
  }),
];

const contentRules = [...CONSULTATION_FIELDS.map(fieldRule), ...examRules];
const isCreate = (req) => isNewRecord(req.body.clrId);

export const getConsultationSchema = [requiredId(query, "clrId", "La consulta")];

export const saveConsultationSchema = [
  optionalIdRule(body, "clrId", "La consulta"),
  body("petId").if((_value, { req }) => isCreate(req)).custom((value) => Boolean(value)).withMessage("Falta la mascota."),
  optionalIdRule(body, "petId", "La mascota"),
  optionalIdRule(body, "vetId", "El veterinario"),
  body("attendedAt").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La fecha de atención no es válida."),
  ...contentRules,
  idempotencyKeyRule(isCreate),
];

const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");

// Con `control`, el cierre agenda la cita del próximo control en la misma transacción (ADR-0010, decisión 5).
export const closeConsultationSchema = [requiredId(body, "clrId", "La consulta"), ...consultationControlRules, transitionKeyRule];

export const correctConsultationSchema = [
  requiredId(body, "clrId", "La consulta"),
  body("correctionReason").custom(isValidReason).withMessage(`El motivo de la corrección debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
  ...contentRules,
  transitionKeyRule,
];

export const getPetWeightHistorySchema = [requiredId(query, "petId", "La mascota")];
