// Reglas comunes de express-validator (ENDPOINT_STANDARD, paso 3). Todo campo de body, query y
// params tiene regla; los mensajes son para el usuario final, en español.
import { body, header, query } from "express-validator";
import { EDITABLE_STATUS_VALUES } from "../constants/status.constants.js";
import { IDEMPOTENCY_HEADER } from "../services/idempotency.service.js";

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

export const requiredId = (location, field, label = field) =>
  location(field).isInt({ min: 1 }).withMessage(`${label} es requerido.`).toInt();

/** ¿El id del body indica un registro nuevo? (0, vacío o ausente → crear). */
export const isNewRecord = (value) => {
  const id = Number(value);
  return !Number.isInteger(id) || id < 1;
};

/** Id que vale 0 o no viene al crear, y mayor que 0 al editar. */
export const saveId = (field) => body(field).optional({ values: "null" }).isInt({ min: 0 }).withMessage(`${field} inválido.`).toInt();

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
