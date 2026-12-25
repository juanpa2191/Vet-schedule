// Validación de la vacunación (ADR-0011, "Validaciones"): topes de texto, fechas y vacuna del catálogo
// o escrita. Lo que depende de la BD (vacuna activa y de la especie, fechas contra la atención,
// estado, responsable) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isValidReason, REASON_MAX, REASON_MIN } from "../clinicalRecords/clinicalRecordsTerms.js";
import { VACCINATION_FIELDS } from "./vaccinationsTerms.js";

const optional = (field) => body(field).optional({ values: "null" });

const fieldRule = (prefix) => ({ field: name, label, type, max }) => {
  const field = `${prefix}${name}`;
  if (type === "text") {
    return optional(field).isString().withMessage(`${label} debe ser texto.`).trim().isLength({ max }).withMessage(`${label} admite hasta ${max} caracteres.`);
  }
  if (type === "id") return optionalIdRule(body, field, label);
  return optional(field).customSanitizer((value) => (value === "" ? null : value)).custom((value) => value === null || isDateOnly(value)).withMessage(`${label} no es válida.`);
};

/** Reglas del contenido de una vacunación; con `prefix` ("vaccination.") para la que llega dentro de otra petición. */
export const vaccinationContentRules = (prefix = "") => [
  ...VACCINATION_FIELDS.map(fieldRule(prefix)),
  body(`${prefix}vaccineOther`)
    .custom((value, { req }) => {
      const content = prefix ? req.body[prefix.slice(0, -1)] ?? {} : req.body;
      return Boolean(content.vaccineId) !== Boolean(String(value ?? "").trim());
    })
    .withMessage("Elige la vacuna del catálogo o escribe su nombre: una de las dos."),
];

const contentRules = vaccinationContentRules();

const isCreate = (req) => isNewRecord(req.body.clrId);
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");

export const getVaccinationSchema = [requiredId(query, "clrId", "La vacunación")];

export const saveVaccinationSchema = [
  optionalIdRule(body, "clrId", "La vacunación"),
  body("petId").if((_value, { req }) => isCreate(req)).custom((value) => Boolean(value)).withMessage("Falta la mascota."),
  optionalIdRule(body, "petId", "La mascota"),
  optionalIdRule(body, "vetId", "El veterinario"),
  body("attendedAt").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La fecha de aplicación no es válida."),
  ...contentRules,
  idempotencyKeyRule(isCreate),
];

export const closeVaccinationSchema = [requiredId(body, "clrId", "La vacunación"), transitionKeyRule];

export const correctVaccinationSchema = [
  requiredId(body, "clrId", "La vacunación"),
  body("correctionReason").custom(isValidReason).withMessage(`El motivo de la corrección debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
  ...contentRules,
  transitionKeyRule,
];

export const previewNextDoseSchema = [
  requiredId(query, "vaccineId", "La vacuna"),
  query("attendedAt").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La fecha de aplicación no es válida."),
];

export const getVaccinationLotsSchema = previewNextDoseSchema;

export const getPetVaccinationsSchema = [requiredId(query, "petId", "La mascota")];

export const getVaccinationCardPdfSchema = [requiredId(query, "petId", "La mascota")];
