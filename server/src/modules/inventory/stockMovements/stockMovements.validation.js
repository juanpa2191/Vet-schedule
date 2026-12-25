// Validación de entradas, salidas, ajustes y consultas del inventario (ADR-0016, "Validaciones").
// Cantidades e importes como texto con hasta dos decimales (DEC-024). Lo que depende de la BD (lote del
// producto, stock, vencimiento contra hoy) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, optionalIdRule, paginationRules, requiredId, requiredText } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { ADJUSTMENT_TYPES, EXIT_TYPES, isOptionalMoney, isQuantity, MOVEMENT_TYPES } from "./stockMovementsTerms.js";

export const REASON_MIN = 3;
export const REASON_MAX = 300;
const MAX_LINES = 50;

const always = () => true;
const dateRule = (location, field, label) =>
  location(field).optional({ values: "falsy" }).custom(isDateOnly).withMessage(`${label} no es válida.`);
const reasonRule = (field, label) =>
  body(field)
    .isString()
    .withMessage(`${label} es obligatorio.`)
    .trim()
    .isLength({ min: REASON_MIN, max: REASON_MAX })
    .withMessage(`${label} debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`);
const quantityRule = (field) => body(field).custom(isQuantity).withMessage("La cantidad debe ser mayor que cero, con hasta dos decimales.");
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");

export const paginationMovementsSchema = [
  ...paginationRules(),
  optionalIdRule(body, "prdId", "El producto"),
  body("type").optional({ values: "falsy" }).isIn(Object.values(MOVEMENT_TYPES)).withMessage("Tipo de movimiento inválido."),
  dateRule(body, "from", "La fecha inicial"),
  dateRule(body, "to", "La fecha final"),
];

export const paginationEntriesSchema = [
  ...paginationRules(),
  body("state").optional({ values: "falsy" }).isIn(["ACTIVE", "VOIDED"]).withMessage("Estado inválido."),
  body("search").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
  dateRule(body, "from", "La fecha inicial"),
  dateRule(body, "to", "La fecha final"),
];

export const getEntrySchema = [requiredId(query, "senId", "La entrada")];

export const createEntrySchema = [
  body("date").custom(isDateOnly).withMessage("La fecha de la entrada no es válida."),
  requiredText("supplier", "El proveedor", 150),
  body("supplierTaxId").optional({ values: "null" }).isString().trim().isLength({ max: 20 }).withMessage("El NIT del proveedor admite hasta 20 caracteres."),
  body("invoiceNumber").optional({ values: "null" }).isString().trim().isLength({ max: 40 }).withMessage("El número de factura admite hasta 40 caracteres."),
  body("notes").optional({ values: "null" }).isString().trim().isLength({ max: 500 }).withMessage("Las observaciones admiten hasta 500 caracteres."),
  body("lines").isArray({ min: 1, max: MAX_LINES }).withMessage(`La entrada lleva entre 1 y ${MAX_LINES} productos.`),
  requiredId(body, "lines.*.prdId", "El producto de cada línea"),
  body("lines.*.lotNumber").optional({ values: "null" }).isString().trim().isLength({ max: 40 }).withMessage("El lote admite hasta 40 caracteres."),
  body("lines.*.expiryDate")
    .optional({ values: "null" })
    .customSanitizer((value) => (value === "" ? null : value))
    .custom((value) => value === null || isDateOnly(value))
    .withMessage("El vencimiento del lote no es válido."),
  quantityRule("lines.*.quantity"),
  body("lines.*.unitCost").custom(isOptionalMoney).withMessage("El costo unitario debe ser un importe no negativo con hasta dos decimales."),
  idempotencyKeyRule(always),
];

export const voidEntrySchema = [requiredId(body, "senId", "La entrada"), reasonRule("reason", "El motivo de la anulación"), transitionKeyRule];

const movementRules = [requiredId(body, "prdId", "El producto"), requiredId(body, "pltId", "El lote"), quantityRule("quantity"), idempotencyKeyRule(always)];

export const createExitSchema = [
  ...movementRules,
  body("type").isIn(EXIT_TYPES).withMessage("Elige el tipo de salida."),
  body("reason").optional({ values: "null" }).isString().trim().isLength({ max: REASON_MAX }).withMessage(`El detalle admite hasta ${REASON_MAX} caracteres.`),
  optionalIdRule(body, "clrId", "El registro clínico"),
];

export const createAdjustmentSchema = [
  ...movementRules,
  body("type").isIn(ADJUSTMENT_TYPES).withMessage("Elige el tipo de ajuste."),
  reasonRule("reason", "El motivo"),
];

// Carga desde Excel (fase 11, bloque C): el archivo en base64 (700 KB de archivo ≈ 960.000 caracteres,
// dentro del límite de 1 MB del cuerpo). El contenido lo valida el service.
const importFileRules = [
  body("file").isString().withMessage("Sube el archivo de Excel (.xlsx).").bail().isLength({ min: 10, max: 1_000_000 }).withMessage("El archivo pesa más de 700 KB."),
  body("fileName").optional({ values: "falsy" }).isString().isLength({ max: 255 }).withMessage("El nombre del archivo es demasiado largo."),
];

export const previewImportSchema = importFileRules;

export const confirmImportSchema = [...importFileRules, idempotencyKeyRule(always)];
