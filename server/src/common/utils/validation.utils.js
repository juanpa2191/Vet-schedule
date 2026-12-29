// Reglas comunes de express-validator (ENDPOINT_STANDARD, paso 3). Todo campo de body, query y
// params tiene regla; los mensajes son para el usuario final, en español.
import { body, header, query } from "express-validator";
import { EDITABLE_STATUS_VALUES } from "../constants/status.constants.js";
import { IDEMPOTENCY_HEADER } from "../services/idempotency.service.js";
import { isId } from "./id.utils.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Paginación, orden y filtro de estado de un listado (POST con body). */
export const paginationRules = () => [
  body("first").optional().isInt({ min: 0 }).withMessage("first debe ser un entero mayor o igual a 0.").toInt(),
  body("rows").optional().isInt({ min: 1 }).withMessage("rows debe ser un entero positivo.").toInt(),
  body("page").optional().isInt({ min: 1 }).withMessage("page debe ser un entero positivo.").toInt(),
  body("limit").optional().isInt({ min: 1 }).withMessage("limit debe ser un entero positivo.").toInt(),
  body("sortField").optional().isString().trim().isLength({ max: 50 }),
  body("sortOrder").optional().isIn([1, -1, "1", "-1"]).withMessage("sortOrder debe ser 1 o -1.").toInt(),
  body("staId").optional({ values: "null" }).isIn(EDITABLE_STATUS_VALUES).withMessage("Estado inválido.").toInt(),
];

// Ids de las tablas de datos: UUID v7 en texto (ADR-0014). Los catálogos con id fijo (permisos,
// páginas, estados) siguen siendo enteros: ver idArrayRule y statusRule.
const toLowerId = (value) => (typeof value === "string" ? value.trim().toLowerCase() : value);

export const requiredId = (location, field, label = field) =>
  location(field)
    .customSanitizer(toLowerId)
    .custom((value) => isId(value))
    .withMessage(`${label} es requerido.`);

/** Id opcional (filtros, selectores): si viene, debe ser un UUID. */
export const optionalIdRule = (location, field, label = field) =>
  location(field)
    .optional({ values: "falsy" })
    .customSanitizer(toLowerId)
    .custom((value) => isId(value))
    .withMessage(`${label} inválido.`);

/** ¿El id del body indica un registro nuevo? (vacío o ausente → crear). */
export const isNewRecord = (value) => value === undefined || value === null || value === "";

/** Id que no viene al crear y es un UUID al editar. */
export const saveId = (field) =>
  body(field)
    .optional({ values: "null" })
    .customSanitizer(toLowerId)
    .custom((value) => value === "" || isId(value))
    .withMessage(`${field} inválido.`);

export const requiredText = (field, label, max = 100) =>
  body(field)
    .isString()
    .withMessage(`${label} es requerido.`)
    .trim()
    .notEmpty()
    .withMessage(`${label} es requerido.`)
    .isLength({ max })
    .withMessage(`${label} admite hasta ${max} caracteres.`);

export const optionalText = (field, label, max = 255, location = body) =>
  location(field)
    .optional({ values: "null" })
    .isString()
    .trim()
    .isLength({ max })
    .withMessage(`${label} admite hasta ${max} caracteres.`);

/** Filtro de un importe, como se escribe en pantalla: "18.600" o "18.600,50" (DEC-051). */
export const amountFilterRule = (field, label) =>
  optionalText(field, label, 25)
    .matches(/^[\d.$ ]*(,\d{0,2})?$/)
    .withMessage(`${label} debe ser un número, con coma para los decimales.`);

export const emailRule = (field = "email") =>
  body(field).isString().trim().isEmail().withMessage("Correo inválido.").isLength({ max: 150 }).normalizeEmail({ gmail_remove_dots: false });

/** Contraseña nueva: mínimo 8 caracteres, con letras y números. */
export const passwordRule = (field, { optional = false } = {}) => {
  const chain = body(field);
  return (optional ? chain.optional({ values: "falsy" }) : chain)
    .isString()
    .withMessage("La contraseña es requerida.")
    .isLength({ min: 8, max: 72 })
    .withMessage("La contraseña debe tener entre 8 y 72 caracteres.")
    .matches(/[A-Za-z]/)
    .withMessage("La contraseña debe tener al menos una letra.")
    .matches(/\d/)
    .withMessage("La contraseña debe tener al menos un número.");
};

export const statusRule = (field = "staId") =>
  body(field).isIn(EDITABLE_STATUS_VALUES).withMessage("Estado inválido: solo activo o inactivo.").toInt();

/** Lista de ids enteros de un catálogo fijo (por ejemplo, per_id). */
export const idArrayRule = (field, label) => [
  body(field).isArray({ max: 500 }).withMessage(`${label} debe ser una lista.`),
  body(`${field}.*`).isInt({ min: 1 }).withMessage(`${label} contiene un id inválido.`).toInt(),
];

/**
 * Idempotency-Key (DEC-016): obligatorio al crear (isCreate(req) verdadero), ignorado al editar.
 * Una clave en el body se ignora.
 */
export const idempotencyKeyRule = (isCreate) =>
  header(IDEMPOTENCY_HEADER).custom((value, { req }) => {
    if (!isCreate(req)) return true;
    if (!value || !UUID.test(value)) {
      throw new Error("Falta el encabezado Idempotency-Key (UUID) para crear.");
    }
    return true;
  });

export const queryId = (field, label = field) => requiredId(query, field, label);
