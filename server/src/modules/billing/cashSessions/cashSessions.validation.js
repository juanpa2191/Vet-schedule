// Validación de los turnos de caja (ADR-0017, "Validaciones"): importes como texto con dos decimales
// (DEC-024) y motivo en ingresos, egresos y cierres ajenos.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, optionalIdRule, paginationRules, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { isMoneyText } from "../../../common/utils/money.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { CASH_MOVEMENT_TYPES } from "./cashSessionsTerms.js";

export const REASON_MIN = 3;
export const REASON_MAX = 300;
const always = () => true;
const amountRule = (field, label) => body(field).custom(isMoneyText).withMessage(`${label} debe ser un importe no negativo con hasta dos decimales.`);
const positive = (field, label) =>
  body(field)
    .custom((value) => isMoneyText(value) && !/^0+(\.0+)?$/.test(String(value).trim().replace(",", ".")))
    .withMessage(`${label} debe ser mayor que cero, con hasta dos decimales.`);
const reasonRule = (field, label, optional = false) => {
  const chain = body(field);
  return (optional ? chain.optional({ values: "falsy" }) : chain)
    .isString()
    .withMessage(`${label} es obligatorio.`)
    .trim()
    .isLength({ min: REASON_MIN, max: REASON_MAX })
    .withMessage(`${label} debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`);
};
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");

export const paginationSessionsSchema = [
  ...paginationRules(),
  body("state").optional({ values: "falsy" }).isIn(["OPEN", "CLOSED"]).withMessage("Estado inválido."),
  optionalIdRule(body, "useId", "La persona"),
  body("from").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha inicial no es válida."),
  body("to").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha final no es válida."),
];

export const getSessionSchema = [requiredId(query, "cshId", "El turno")];

export const openSessionSchema = [amountRule("openingAmount", "La base"), idempotencyKeyRule(always)];

export const addMovementSchema = [
  requiredId(body, "cshId", "El turno"),
  body("type").isIn(Object.values(CASH_MOVEMENT_TYPES)).withMessage("Elige si es un ingreso o un egreso."),
  positive("amount", "El valor"),
  reasonRule("reason", "El motivo"),
  idempotencyKeyRule(always),
];

export const closeSessionSchema = [
  requiredId(body, "cshId", "El turno"),
  amountRule("countedAmount", "El efectivo contado"),
  reasonRule("reason", "El motivo", true),
  transitionKeyRule,
];
