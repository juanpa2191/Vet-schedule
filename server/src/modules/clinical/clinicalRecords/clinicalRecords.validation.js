// Validación de la base de la historia clínica (ADR-0009, "Validaciones").
import { body, header, query } from "express-validator";
import { optionalIdRule, paginationRules, requiredId } from "../../../common/utils/validation.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isValidReason, REASON_MAX, REASON_MIN, RECORD_STATES, RECORD_TYPES } from "./clinicalRecordsTerms.js";

export const paginationClinicalRecordsSchema = [
  ...paginationRules(),
  optionalIdRule(body, "petId", "La mascota"),
  body("state").optional({ values: "falsy" }).isIn(Object.values(RECORD_STATES)).withMessage("Estado inválido."),
  body("type").optional({ values: "falsy" }).isIn(Object.values(RECORD_TYPES)).withMessage("Tipo inválido."),
  body("mine").optional().isBoolean().withMessage("Filtro inválido.").toBoolean(),
];

export const getClinicalRecordSchema = [requiredId(query, "clrId", "El registro")];

export const voidClinicalRecordSchema = [
  requiredId(body, "clrId", "El registro"),
  body("reason").custom(isValidReason).withMessage(`El motivo debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
  // Anular es una transición: la clave es opcional y, si viene, la repetición devuelve lo mismo (DEC-016).
  header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID."),
];
