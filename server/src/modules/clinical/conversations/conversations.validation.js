// Validación de la bandeja de WhatsApp (ADR-0023, "Validaciones"): forma de cada petición. Lo que depende
// de la BD (conversación de la clínica, cuenta activa, ventana de 24 horas, propietario y mascota de la
// clínica, consentimiento) va en el service.
import { body, header, query } from "express-validator";
import { optionalIdRule, paginationRules, requiredId } from "../../../common/utils/validation.utils.js";
import { isId } from "../../../common/utils/id.utils.js";
import { isValidMobile, normalizeMobile } from "../../../common/utils/phone.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { REPLY_MAX, TABS } from "./conversationsTerms.js";

/** La clave viaja en el encabezado (DEC-016); al enviar es obligatoria. */
const sendKeyRule = header(IDEMPOTENCY_HEADER).isUUID().withMessage("Falta el encabezado Idempotency-Key (UUID) para enviar.");
const toLowerId = (value) => (typeof value === "string" ? value.trim().toLowerCase() : value);

/** Id que puede venir vacío (null) para quitar el valor: ligar sin propietario, quitar la asignación. */
const nullableId = (field, label) =>
  body(field)
    .customSanitizer(toLowerId)
    .custom((value) => value === null || isId(value))
    .withMessage(`${label} no es válido.`);

const mobileRule = (field, label) =>
  body(field)
    .isString()
    .withMessage(`${label} es requerido.`)
    .customSanitizer(normalizeMobile)
    .custom(isValidMobile)
    .withMessage(`${label} debe ser un celular válido, por ejemplo +573001234567.`);

export const paginationConversationsSchema = [
  ...paginationRules(),
  body("tab").optional({ values: "falsy" }).isIn(TABS).withMessage("La pestaña no es válida."),
  body("search").optional({ values: "null" }).isString().trim().isLength({ max: 100 }).withMessage("La búsqueda admite hasta 100 caracteres."),
];

export const conversationQuerySchema = [requiredId(query, "cnvId", "La conversación")];

export const findConversationSchema = [
  optionalIdRule(query, "ownId", "El propietario"),
  optionalIdRule(query, "petId", "La mascota"),
  query("ownId").custom((value, { req }) => Boolean(value) !== Boolean(req.query.petId)).withMessage("Indica el propietario o la mascota."),
];

export const messageFileSchema = [
  requiredId(query, "cmsId", "El mensaje"),
  query("download").optional().isBoolean().withMessage("download debe ser true o false.").toBoolean(),
];

export const sendMessageSchema = [
  requiredId(body, "cnvId", "La conversación"),
  body("text")
    .isString()
    .withMessage("Escribe el mensaje.")
    .custom((value) => value.trim().length >= 1)
    .withMessage("Escribe el mensaje.")
    .isLength({ max: REPLY_MAX })
    .withMessage(`El mensaje admite hasta ${REPLY_MAX} caracteres.`),
  sendKeyRule,
];

export const sendResumeTemplateSchema = [requiredId(body, "cnvId", "La conversación"), sendKeyRule];

export const retryMessageSchema = [requiredId(body, "cmsId", "El mensaje")];

export const conversationActionSchema = [requiredId(body, "cnvId", "La conversación")];

export const linkConversationSchema = [
  requiredId(body, "cnvId", "La conversación"),
  nullableId("ownId", "El propietario"),
  body("petId")
    .optional({ values: "undefined" })
    .customSanitizer(toLowerId)
    .custom((value) => value === null || isId(value))
    .withMessage("La mascota no es válida."),
];

export const assignConversationSchema = [requiredId(body, "cnvId", "La conversación"), nullableId("useId", "El usuario")];

export const simulateInboundSchema = [
  mobileRule("from", "El número del propietario"),
  body("name").optional({ values: "null" }).isString().trim().isLength({ max: 150 }).withMessage("El nombre admite hasta 150 caracteres."),
  body("text")
    .isString()
    .withMessage("Escribe el mensaje.")
    .custom((value) => value.trim().length >= 1)
    .withMessage("Escribe el mensaje.")
    .isLength({ max: REPLY_MAX })
    .withMessage(`El mensaje admite hasta ${REPLY_MAX} caracteres.`),
];

export const connectAccountSchema = [
  mobileRule("displayPhone", "El número de WhatsApp"),
  body("credentials")
    .optional({ values: "null" })
    .custom((value) => typeof value === "string" || (typeof value === "object" && !Array.isArray(value)))
    .withMessage("Las credenciales no son válidas.")
    .bail()
    .custom((value) => JSON.stringify(value).length <= 3000)
    .withMessage("Las credenciales son demasiado largas."),
];
