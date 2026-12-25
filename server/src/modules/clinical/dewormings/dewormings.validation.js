// Validación de la desparasitación (ADR-0021, "Validaciones"): tipo y vía de la lista, producto del
// inventario (lote y cantidad) o escrito, topes de texto, peso y fechas. Lo que depende de la BD
// (medicamento activo de la clínica, lote vencido, existencias, fechas contra la atención, estado,
// responsable) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isValidReason, REASON_MAX, REASON_MIN } from "../clinicalRecords/clinicalRecordsTerms.js";
import {
  DEWORMING_FIELDS,
  DEWORMING_ROUTES,
  DEWORMING_TYPES,
  isDewormingQuantity,
  isWeight,
  PRODUCT_OTHER_MAX,
  PRODUCT_OTHER_MIN,
  QUANTITY_MAX,
  WEIGHT_MAX,
} from "./dewormingsTerms.js";

const TYPES = Object.values(DEWORMING_TYPES);
const optional = (field) => body(field).optional({ values: "null" });
const blankToNull = (value) => (value === "" ? null : value);

const fieldRule = (prefix) => ({ field: name, label, type, max }) => {
  const field = `${prefix}${name}`;
  if (name === "type") return body(field).isIn(TYPES).withMessage("Elige el tipo: interna, externa o las dos.");
  if (name === "route") return optional(field).customSanitizer(blankToNull).custom((value) => value === null || DEWORMING_ROUTES.includes(value)).withMessage("La vía no es válida.");
  if (name === "productOther") {
    return optional(field)
      .isString()
      .withMessage(`${label} debe ser texto.`)
      .trim()
      .custom((value) => value === "" || (value.length >= PRODUCT_OTHER_MIN && value.length <= PRODUCT_OTHER_MAX))
      .withMessage(`${label} debe tener entre ${PRODUCT_OTHER_MIN} y ${PRODUCT_OTHER_MAX} caracteres.`);
  }
  if (type === "text") {
    return optional(field).isString().withMessage(`${label} debe ser texto.`).trim().isLength({ max }).withMessage(`${label} admite hasta ${max} caracteres.`);
  }
  if (type === "id") return optionalIdRule(body, field, label);
  if (type === "quantity") {
    return optional(field).customSanitizer(blankToNull).custom((value) => value === null || isDewormingQuantity(value)).withMessage(`La cantidad usada va de 0,01 a ${QUANTITY_MAX}, con hasta 2 decimales.`);
  }
  if (type === "weight") {
    return optional(field).customSanitizer(blankToNull).custom((value) => value === null || isWeight(value)).withMessage(`El peso va de 0,01 a ${WEIGHT_MAX} kg.`);
  }
  return optional(field).customSanitizer(blankToNull).custom((value) => value === null || isDateOnly(value)).withMessage(`${label} no es válida.`);
};

/** Reglas del contenido de una desparasitación; con `prefix` ("deworming.") para la que llega dentro de otra petición. */
export const dewormingContentRules = (prefix = "") => {
  const contentOf = (req) => (prefix ? (req.body[prefix.slice(0, -1)] ?? {}) : req.body);
  return [
    ...DEWORMING_FIELDS.map(fieldRule(prefix)),
    body(`${prefix}productOther`)
      .custom((value, { req }) => Boolean(contentOf(req).lotId) !== Boolean(String(value ?? "").trim()))
      .withMessage("Elige el producto del inventario o escribe su nombre: uno de los dos."),
    body(`${prefix}quantity`)
      .custom((value, { req }) => !contentOf(req).lotId || Boolean(String(value ?? "").trim()))
      .withMessage("Escribe la cantidad usada del producto."),
  ];
};

const contentRules = dewormingContentRules();

const isCreate = (req) => isNewRecord(req.body.clrId);
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");

export const getDewormingSchema = [requiredId(query, "clrId", "La desparasitación")];

export const saveDewormingSchema = [
  optionalIdRule(body, "clrId", "La desparasitación"),
  body("petId").if((_value, { req }) => isCreate(req)).custom((value) => Boolean(value)).withMessage("Falta la mascota."),
  optionalIdRule(body, "petId", "La mascota"),
  optionalIdRule(body, "vetId", "El veterinario"),
  body("attendedAt").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La fecha de atención no es válida."),
  ...contentRules,
  idempotencyKeyRule(isCreate),
];

export const closeDewormingSchema = [requiredId(body, "clrId", "La desparasitación"), transitionKeyRule];

export const correctDewormingSchema = [
  requiredId(body, "clrId", "La desparasitación"),
  body("correctionReason").custom(isValidReason).withMessage(`El motivo de la corrección debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
  ...contentRules,
  transitionKeyRule,
];

const attendedAtQuery = query("attendedAt").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La fecha de atención no es válida.");

export const previewNextDateSchema = [query("type").isIn(TYPES).withMessage("Elige el tipo: interna, externa o las dos."), attendedAtQuery];

export const getDewormingLotsSchema = [attendedAtQuery];

export const getPetDewormingsSchema = [requiredId(query, "petId", "La mascota")];
