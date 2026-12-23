// Validación de las ventas (ADR-0017, "Validaciones"). Cantidades e importes como texto con hasta dos
// decimales (DEC-024). Lo que depende de la BD (precio del catálogo, atención de la mascota, stock,
// modo de facturación) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, optionalText, paginationRules, requiredId, saveId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { isMoneyText, isOptionalMoneyText } from "../../../common/utils/money.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isQuantity } from "../../inventory/stockMovements/stockMovementsTerms.js";
import { PAYMENT_METHOD_CODES } from "../cashSessions/cashSessionsTerms.js";
import { BUYER_TYPES, LINE_KINDS, MAX_LINES, SALE_STATES } from "./salesTerms.js";

export const REASON_MIN = 3;
export const REASON_MAX = 300;
const MAX_PAYMENTS = 10;
const positiveMoney = (value) => isMoneyText(value) && !/^0+(\.0+)?$/.test(String(value).trim().replace(",", "."));

export const paginationSalesSchema = [
  ...paginationRules(),
  body("state").optional({ values: "falsy" }).isIn(Object.values(SALE_STATES)).withMessage("Estado inválido."),
  body("search").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
  optionalIdRule(body, "ownId", "El propietario"),
  optionalIdRule(body, "petId", "La mascota"),
  body("from").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha inicial no es válida."),
  body("to").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha final no es válida."),
];

export const getSaleSchema = [requiredId(query, "salId", "La venta")];

export const pendingChargesSchema = [optionalIdRule(query, "ownId", "El propietario"), optionalIdRule(query, "petId", "La mascota")];

export const saveSaleSchema = [
  saveId("salId"),
  body("buyerType").isIn(Object.values(BUYER_TYPES)).withMessage("Elige si se cobra a un propietario o a consumidor final."),
  optionalIdRule(body, "ownId", "El propietario"),
  optionalIdRule(body, "petId", "La mascota"),
  optionalText("notes", "Las observaciones", 500),
  body("lines").isArray({ min: 1, max: MAX_LINES }).withMessage(`Agrega entre 1 y ${MAX_LINES} líneas.`),
  body("lines.*.kind").isIn(Object.values(LINE_KINDS)).withMessage("Cada línea es un servicio o un producto."),
  optionalIdRule(body, "lines.*.svcId", "El servicio"),
  optionalIdRule(body, "lines.*.prdId", "El producto"),
  optionalIdRule(body, "lines.*.pltId", "El lote"),
  optionalIdRule(body, "lines.*.clrId", "La atención"),
  body("lines.*").custom((line) => (line?.kind === LINE_KINDS.SERVICE ? Boolean(line.svcId) && !line.prdId : Boolean(line?.prdId) && !line.svcId)).withMessage("Cada línea lleva su servicio o su producto."),
  body("lines.*.quantity").custom(isQuantity).withMessage("La cantidad debe ser mayor que cero, con hasta dos decimales."),
  body("lines.*.unitPrice").custom(isOptionalMoneyText).withMessage("El precio debe ser un importe no negativo con hasta dos decimales."),
  body("lines.*.discount").custom(isOptionalMoneyText).withMessage("El descuento debe ser un importe no negativo con hasta dos decimales."),
  idempotencyKeyRule((req) => isNewRecord(req.body.salId)),
];

export const discardSaleSchema = [
  requiredId(body, "salId", "La venta"),
  body("reason")
    .isString()
    .withMessage("El motivo es obligatorio.")
    .trim()
    .isLength({ min: REASON_MIN, max: REASON_MAX })
    .withMessage(`El motivo debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`),
];

export const confirmSaleSchema = [
  requiredId(body, "salId", "La venta"),
  body("payments").isArray({ min: 1, max: MAX_PAYMENTS }).withMessage(`Registra entre 1 y ${MAX_PAYMENTS} pagos.`),
  body("payments.*.method").isIn(PAYMENT_METHOD_CODES).withMessage("Medio de pago inválido."),
  body("payments.*.amount").custom(positiveMoney).withMessage("Cada pago debe ser mayor que cero, con hasta dos decimales."),
  optionalText("payments.*.reference", "La referencia del pago", 60),
  header(IDEMPOTENCY_HEADER).isUUID().withMessage("Falta el encabezado Idempotency-Key (UUID) para cobrar."),
];
