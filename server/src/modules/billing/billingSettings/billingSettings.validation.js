// Validación de la configuración de facturación (ADR-0017, "Validaciones"). Lo que depende de la BD
// (municipio activo, cruces de rango, requisitos del modo electrónico) va en el service.
import { body } from "express-validator";
import { idempotencyKeyRule, optionalIdRule } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { DOC_MODES, ELECTRONIC_RESOLUTION_TYPES, PERSON_TYPES, TAX_RESPONSIBILITIES } from "./billingSettingsTerms.js";
import { PROVIDER_NAMES } from "../electronicDocuments/providers.js";

const always = () => true;
const optionalString = (field, label, max) =>
  body(field).optional({ values: "null" }).isString().withMessage(`${label} no es válido.`).trim().isLength({ max }).withMessage(`${label} admite hasta ${max} caracteres.`);

export const saveSettingsSchema = [
  body("mode").optional({ values: "falsy" }).isIn(Object.values(DOC_MODES)).withMessage("Modo de documento inválido."),
  optionalString("legalName", "La razón social", 150),
  body("personType").optional({ values: "falsy" }).isIn(PERSON_TYPES).withMessage("Tipo de persona inválido."),
  body("vatResponsible").optional({ values: "null" }).isBoolean().withMessage("Indica si la clínica es responsable de IVA.").toBoolean(),
  body("taxResponsibilities").optional({ values: "null" }).isArray({ max: 5 }).withMessage("Las responsabilidades fiscales deben ser una lista."),
  body("taxResponsibilities.*").isIn(Object.keys(TAX_RESPONSIBILITIES)).withMessage("Responsabilidad fiscal desconocida."),
  optionalIdRule(body, "munId", "El municipio"),
  optionalString("address", "La dirección", 200),
  body("email").optional({ values: "falsy" }).isString().trim().isEmail().withMessage("El correo de facturación no es válido.").isLength({ max: 150 }),
  body("provider").optional({ values: "falsy" }).isIn(PROVIDER_NAMES).withMessage("Proveedor inválido."),
];

export const saveCredentialsSchema = [
  body("credentials")
    .custom((value) => value === null || (typeof value === "object" && !Array.isArray(value) && JSON.stringify(value).length <= 2000))
    .withMessage("Las credenciales deben ser un objeto de hasta 2000 caracteres, o vacías para borrarlas."),
];

export const saveResolutionSchema = [
  body("docType").isIn(ELECTRONIC_RESOLUTION_TYPES).withMessage("Elige si la numeración es de facturas o de notas crédito."),
  body("resolutionNumber")
    .if(body("docType").equals("INVOICE"))
    .isString()
    .trim()
    .isLength({ min: 1, max: 30 })
    .withMessage("Escribe el número de la resolución de la DIAN (hasta 30 caracteres)."),
  optionalString("resolutionNumber", "El número de la resolución", 30),
  body("prefix")
    .isString()
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9]{1,4}$/)
    .withMessage("El prefijo lleva de 1 a 4 letras o números."),
  body("from").isInt({ min: 1, max: 4_294_967_295 }).withMessage("El número inicial debe ser un entero mayor que cero.").toInt(),
  body("to")
    .isInt({ min: 1, max: 4_294_967_295 })
    .withMessage("El número final debe ser un entero mayor que cero.")
    .toInt()
    .custom((value, { req }) => Number(value) >= Number(req.body.from))
    .withMessage("El número final no puede ser menor que el inicial."),
  body("validFrom")
    .if(body("docType").equals("INVOICE"))
    .custom(isDateOnly)
    .withMessage("La fecha de inicio de la vigencia no es válida."),
  body("validTo")
    .if(body("docType").equals("INVOICE"))
    .custom(isDateOnly)
    .withMessage("La fecha de fin de la vigencia no es válida.")
    .custom((value, { req }) => !req.body.validFrom || value >= req.body.validFrom)
    .withMessage("La vigencia termina antes de empezar."),
  body("validFrom").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha de inicio de la vigencia no es válida."),
  body("validTo").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha de fin de la vigencia no es válida."),
  optionalString("technicalKey", "La clave técnica", 100),
  idempotencyKeyRule(always),
];
