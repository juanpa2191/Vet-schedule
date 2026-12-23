// Validación de las notas crédito (ADR-0017, decisión 13). Lo que depende de la venta (lo que queda por
// acreditar, si la factura está aceptada, el efectivo del turno) va en el service.
import { body, header } from "express-validator";
import { requiredId } from "../../../common/utils/validation.utils.js";
import { isOptionalMoneyText } from "../../../common/utils/money.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isQuantity } from "../../inventory/stockMovements/stockMovementsTerms.js";
import { PAYMENT_METHOD_CODES } from "../cashSessions/cashSessionsTerms.js";
import { CREDIT_CONCEPTS, MAX_LINES } from "../sales/salesTerms.js";

export const REASON_MIN = 3;
export const REASON_MAX = 300;

export const createCreditNoteSchema = [
  requiredId(body, "salId", "La venta"),
  body("concept").isIn(Object.values(CREDIT_CONCEPTS)).withMessage("Elige el concepto de la nota crédito."),
  body("reason")
    .isString()
    .withMessage("El motivo es obligatorio.")
    .trim()
    .isLength({ min: REASON_MIN, max: REASON_MAX })
    .withMessage(`El motivo debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
  body("refundMethod").isIn(PAYMENT_METHOD_CODES).withMessage("Elige cómo se devuelve el dinero."),
  body("lines").isArray({ min: 1, max: MAX_LINES }).withMessage("Elige al menos una línea."),
  requiredId(body, "lines.*.slnId", "La línea"),
  body("lines.*.quantity").optional({ values: "null" }).custom(isQuantity).withMessage("La cantidad debe ser mayor que cero, con hasta dos decimales."),
  body("lines.*.amount").custom(isOptionalMoneyText).withMessage("El valor debe ser un importe con hasta dos decimales."),
  body("lines.*.restock").optional().isBoolean().withMessage("Indica si las unidades vuelven al inventario.").toBoolean(),
  header(IDEMPOTENCY_HEADER).isUUID().withMessage("Falta el encabezado Idempotency-Key (UUID) para registrar la nota."),
];
