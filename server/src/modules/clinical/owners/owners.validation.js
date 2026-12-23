// Validación de propietarios y consentimientos (ADR-0007, "Validaciones").
import { body, query } from "express-validator";
import {
  idempotencyKeyRule,
  isNewRecord,
  optionalIdRule,
  optionalText,
  paginationRules,
  requiredId,
  requiredText,
  saveId,
  statusRule,
} from "../../../common/utils/validation.utils.js";
import { isValidPhone, isValidMobile, normalizeMobile } from "../../../common/utils/phone.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { CONSENT_METHODS, DOCUMENT_TYPES, isValidDocumentNumber, normalizeDocumentNumber } from "./ownersTerms.js";

const isCreate = (req) => isNewRecord(req.body.ownId);

const DOCUMENT_HINTS = Object.freeze({
  CC: "La cédula lleva de 5 a 10 dígitos.",
  TI: "La tarjeta de identidad lleva de 8 a 11 dígitos.",
  NIT: "El NIT va con guion y dígito de verificación correcto (900123456-8).",
  CE: "La cédula de extranjería lleva de 3 a 15 letras o dígitos.",
  PAS: "El pasaporte lleva de 5 a 20 letras o dígitos.",
  OTHER: "El documento lleva de 3 a 20 letras, dígitos o guiones.",
});

/** Consentimiento: obligatorio al crear (prefijo "consent."), o el cuerpo entero al registrar uno nuevo. */
const consentRules = (prefix, { optionalIf } = {}) => {
  const field = (name) => {
    const chain = body(`${prefix}${name}`);
    return optionalIf ? chain.if((_value, { req }) => !optionalIf(req)) : chain;
  };
  return [
    field("method").isIn(CONSENT_METHODS).withMessage("Indica cómo se obtuvo el consentimiento."),
    field("acceptedAt").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha de aceptación no es válida."),
    ...["email", "sms", "whatsapp"].map((channel) => field(`channels.${channel}`).optional().isBoolean().withMessage("Canal inválido.").toBoolean()),
  ];
};

export const paginationOwnersSchema = [
  ...paginationRules(),
  optionalText("search", "La búsqueda", 100),
  optionalText("name", "El nombre", 150),
  optionalText("documentNumber", "El documento", 20),
];

export const getOwnerSchema = [requiredId(query, "ownId", "El propietario")];

export const getOwnersSelectSchema = [optionalText("search", "La búsqueda", 100, query), optionalIdRule(query, "includeId", "El propietario")];

export const saveOwnerSchema = [
  saveId("ownId"),
  body("documentType").isIn(DOCUMENT_TYPES).withMessage("El tipo de documento no es válido."),
  body("documentNumber")
    .customSanitizer(normalizeDocumentNumber)
    .custom((value, { req }) => {
      if (!value) throw new Error("Falta el número de documento.");
      if (!isValidDocumentNumber(req.body.documentType, value)) throw new Error(DOCUMENT_HINTS[req.body.documentType] ?? "El documento no es válido.");
      return true;
    }),
  requiredText("name", "El nombre", 150),
  body("mobile")
    .customSanitizer(normalizeMobile)
    .custom(isValidMobile)
    .withMessage("El móvil no es válido: 10 dígitos si es de Colombia, o con + y el indicativo del país."),
  body("email").optional({ values: "falsy" }).isString().trim().isEmail().withMessage("Correo inválido.").isLength({ max: 150 }),
  body("phone").optional({ values: "falsy" }).custom(isValidPhone).withMessage("El teléfono fijo no es válido."),
  optionalText("address", "La dirección", 200),
  optionalText("city", "La ciudad", 100),
  body("personType").optional({ values: "falsy" }).isIn(["NATURAL", "LEGAL"]).withMessage("El tipo de persona no es válido."),
  optionalIdRule(body, "munId", "El municipio"),
  optionalText("contactName", "El contacto autorizado", 150),
  body("contactPhone").optional({ values: "falsy" }).custom(isValidPhone).withMessage("El teléfono del contacto no es válido."),
  ...consentRules("consent.", { optionalIf: (req) => !isCreate(req) }),
  idempotencyKeyRule(isCreate),
];

export const saveConsentSchema = [requiredId(body, "ownId", "El propietario"), ...consentRules("")];

export const revokeConsentSchema = [
  requiredId(body, "ownId", "El propietario"),
  requiredText("reason", "El motivo", 255),
];

export const changeStatusOwnerSchema = [requiredId(body, "ownId", "El propietario"), statusRule("staId")];

export const deleteOwnerSchema = [requiredId(body, "ownId", "El propietario")];
