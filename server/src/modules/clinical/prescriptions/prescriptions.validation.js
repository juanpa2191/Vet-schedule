// Validación de la fórmula (ADR-0012, "Validaciones"): topes de texto, medicamentos con sus campos
// obligatorios y cantidad entera positiva. Lo que depende de la BD (consulta de origen, estado,
// responsable, firma) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, requiredId } from "../../../common/utils/validation.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isValidReason, REASON_MAX, REASON_MIN } from "../clinicalRecords/clinicalRecordsTerms.js";
import { ITEM_FIELDS, MAX_ITEMS, PRESCRIPTION_FIELDS } from "./prescriptionsTerms.js";

const fieldRule = ({ field, label, type, max }) =>
  type === "id"
    ? optionalIdRule(body, field, label)
    : body(field).optional({ values: "null" }).isString().withMessage(`${label} debe ser texto.`).trim().isLength({ max }).withMessage(`${label} admite hasta ${max} caracteres.`);

const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const itemRule = ({ field, label, type, min, max, required }) => {
  const rule = body(`items.*.${field}`);
  if (type === "int") {
    return rule
      .customSanitizer((value) => (value === "" ? null : value))
      .optional({ values: "null" })
      .custom((value) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max)
      .withMessage(`${capitalized(label)} es un entero de ${min} a ${max}.`);
  }
  const text = (required ? rule.custom((value) => String(value ?? "").trim() !== "").withMessage(`Falta ${label} en un medicamento.`).bail() : rule.optional({ values: "null" })).isString().withMessage(`${capitalized(label)} debe ser texto.`).trim();
  return text.isLength({ max }).withMessage(`${capitalized(label)} admite hasta ${max} caracteres.`);
};

const contentRules = [
  ...PRESCRIPTION_FIELDS.map(fieldRule),
  body("items").optional({ values: "null" }).isArray({ max: MAX_ITEMS }).withMessage(`Los medicamentos son una lista de hasta ${MAX_ITEMS}.`),
  ...ITEM_FIELDS.map(itemRule),
];

const isCreate = (req) => isNewRecord(req.body.clrId);
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");

export const getPrescriptionSchema = [requiredId(query, "clrId", "La fórmula")];

export const savePrescriptionSchema = [
  optionalIdRule(body, "clrId", "La fórmula"),
  body("petId").if((_value, { req }) => isCreate(req)).custom((value) => Boolean(value)).withMessage("Falta la mascota."),
  optionalIdRule(body, "petId", "La mascota"),
  optionalIdRule(body, "vetId", "El veterinario"),
  body("attendedAt").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La fecha de la fórmula no es válida."),
  ...contentRules,
  idempotencyKeyRule(isCreate),
];

export const closePrescriptionSchema = [requiredId(body, "clrId", "La fórmula"), transitionKeyRule];

export const correctPrescriptionSchema = [
  requiredId(body, "clrId", "La fórmula"),
  body("correctionReason").custom(isValidReason).withMessage(`El motivo de la corrección debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
  ...contentRules,
  transitionKeyRule,
];

export const getPrescriptionPdfSchema = [requiredId(query, "clrId", "La fórmula")];

export const getPrescriptionOriginsSchema = [requiredId(query, "petId", "La mascota")];
