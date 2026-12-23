// Esquemas de express-validator de un catálogo (DEC-020), generados desde su config de defineMaster:
// cada campo del body, la query y los params tiene regla (ENDPOINT_STANDARD, paso 3).
import { body, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, optionalText, paginationRules, requiredId, saveId, statusRule } from "./validation.utils.js";
import { isId } from "./id.utils.js";
import { isMoneyText } from "./money.utils.js";

// Mensajes sin género: la etiqueta trae su artículo ("La especie") y sirve igual para cualquier campo.
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

const fieldRule = (field) => {
  if (field.type === "int") {
    const chain = body(field.field);
    // Opcional solo si viene vacío (null o ausente): un 0 se valida contra el rango.
    return (field.required ? chain.exists({ values: "null" }).withMessage(`Falta ${lowerFirst(field.label)}.`) : chain.optional({ values: "null" }))
      .isInt({ min: field.min ?? 0, max: field.max ?? 2_147_483_647 })
      .withMessage(`El valor de ${lowerFirst(field.label)} debe ser un número entero entre ${field.min ?? 0} y ${field.max ?? "el máximo"}.`)
      .toInt();
  }
  if (field.type === "reference") {
    const chain = body(field.field);
    return (field.required ? chain : chain.optional({ values: "falsy" }))
      .customSanitizer((value) => (typeof value === "string" ? value.trim().toLowerCase() : value))
      .custom((value) => isId(value))
      .withMessage(field.required ? `Falta ${lowerFirst(field.label)}.` : `El valor de ${lowerFirst(field.label)} no es válido.`);
  }
  if (field.type === "money") {
    const chain = body(field.field);
    return (field.required ? chain.exists({ values: "falsy" }).withMessage(`Falta ${lowerFirst(field.label)}.`) : chain.optional({ values: "falsy" }))
      .custom(isMoneyText)
      .withMessage(`${field.label} debe ser un importe no negativo con hasta dos decimales.`);
  }
  if (field.type === "code") {
    const chain = body(field.field);
    return (field.required ? chain : chain.optional({ values: "falsy" })).isIn(field.options).withMessage(`El valor de ${lowerFirst(field.label)} no es válido.`);
  }
  if (!field.required) return optionalText(field.field, field.label, field.maxLength ?? 255);
  return body(field.field)
    .isString()
    .withMessage(`${field.label} es requerido.`)
    .trim()
    .notEmpty()
    .withMessage(`${field.label} es requerido.`)
    .isLength({ max: field.maxLength ?? 255 })
    .withMessage(`${field.label} admite hasta ${field.maxLength ?? 255} caracteres.`);
};

export const createMasterSchemas = (config) => {
  const id = config.idField;
  const filterRules = config.fields
    .filter((field) => field.filter)
    .map((field) => {
      if (field.type === "reference") return optionalIdRule(body, field.field, field.label);
      if (field.type === "code") return body(field.field).optional({ values: "falsy" }).isIn(field.options).withMessage(`El valor de ${lowerFirst(field.label)} no es válido.`);
      return optionalText(field.field, field.label, field.maxLength ?? 255);
    });
  const selectRules = config.selectFilters.map((name) => {
    const field = config.fields.find((f) => f.field === name);
    return optionalIdRule(query, field.field, field.label);
  });
  return {
    pagination: [...paginationRules(), ...filterRules],
    get: [requiredId(query, id, `${config.feminine ? "La" : "El"} ${config.label}`)],
    select: [optionalIdRule(query, "includeId", "El registro"), ...selectRules],
    save: [saveId(id), ...config.fields.map(fieldRule), idempotencyKeyRule((req) => isNewRecord(req.body[id]))],
    changeStatus: [requiredId(body, id, `${config.feminine ? "La" : "El"} ${config.label}`), statusRule("staId")],
    remove: [requiredId(body, id, `${config.feminine ? "La" : "El"} ${config.label}`)],
  };
};
