// Validación de los productos (ADR-0016, "Validaciones"): tipo, unidad, textos con tope, cantidades e
// importes como texto con dos decimales (DEC-024). Lo que depende de la BD (vacuna activa, duplicados,
// movimientos) va en el service.
import { VAT_TREATMENTS } from "../../../common/utils/money.utils.js";
import { body, query } from "express-validator";
import {
  idempotencyKeyRule,
  isNewRecord,
  optionalIdRule,
  paginationRules,
  requiredId,
  requiredText,
  saveId,
  statusRule,
} from "../../../common/utils/validation.utils.js";
import { PRODUCT_TYPES, PRODUCT_UNITS } from "./productsTerms.js";
import { ALERTS, isOptionalMoney, isOptionalStock } from "../stockMovements/stockMovementsTerms.js";

const TYPES = Object.values(PRODUCT_TYPES);
const optional = (field) => body(field).optional({ values: "null" });
const optionalText = (field, label, max) =>
  optional(field).isString().withMessage(`${label} debe ser texto.`).trim().isLength({ max }).withMessage(`${label} admite hasta ${max} caracteres.`);

export const paginationProductsSchema = [
  ...paginationRules(),
  body("type").optional({ values: "falsy" }).isIn(TYPES).withMessage("Tipo de producto inválido."),
  body("alert").optional({ values: "falsy" }).isIn(Object.values(ALERTS)).withMessage("Alerta inválida."),
  body("search").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
];

export const getProductSchema = [requiredId(query, "prdId", "El producto")];

export const getProductsSelectSchema = [
  query("search").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
  query("type").optional({ values: "falsy" }).isIn(TYPES).withMessage("Tipo de producto inválido."),
  optionalIdRule(query, "includeId", "El producto"),
];

export const saveProductSchema = [
  saveId("prdId"),
  requiredText("name", "El nombre", 120),
  body("type").isIn(TYPES).withMessage("Elige el tipo de producto."),
  body("unit").isIn(PRODUCT_UNITS).withMessage("Elige la unidad del producto."),
  optionalText("presentation", "La presentación", 80),
  optionalText("brand", "El laboratorio o la marca", 80),
  optionalText("code", "El código", 40),
  body("tracksLots").optional({ values: "null" }).isBoolean().withMessage("Indica si el producto maneja lotes.").toBoolean(),
  body("minStock").custom(isOptionalStock).withMessage("El stock mínimo debe ser un número no negativo con hasta dos decimales."),
  body("salePrice").custom(isOptionalMoney).withMessage("El precio de venta debe ser un importe no negativo con hasta dos decimales."),
  body("vat").optional({ values: "falsy" }).isIn(VAT_TREATMENTS).withMessage("Elige el IVA del producto."),
  optionalIdRule(body, "vaccineId", "La vacuna del catálogo"),
  idempotencyKeyRule((req) => isNewRecord(req.body.prdId)),
];

export const changeProductStatusSchema = [requiredId(body, "prdId", "El producto"), statusRule("staId")];
