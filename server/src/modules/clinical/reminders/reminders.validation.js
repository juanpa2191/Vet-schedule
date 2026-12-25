// Validación de los recordatorios (ADR-0018, "Validaciones"): forma de la configuración y de los filtros.
// Lo que depende de la BD (prueba hecha, canal activo) va en el service.
import { body, header, query } from "express-validator";
import { optionalIdRule, paginationRules, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { CHANNELS, REMINDER_STATES, REMINDER_TYPES, SETTINGS_LIMITS } from "./remindersTerms.js";

const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");
const CHANNEL_VALUES = Object.values(CHANNELS);
const time = (field, label) => body(field).matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage(`${label} va en formato HH:MM.`);

export const saveSettingsSchema = [
  body(["enabled", "emailEnabled", "whatsappEnabled"]).isBoolean({ strict: true }).withMessage("Los interruptores van en sí o no."),
  body("preferredChannel").optional({ values: "null" }).isIn(CHANNEL_VALUES).withMessage("El canal preferido no es válido."),
  body("appointmentHours").isInt({ min: SETTINGS_LIMITS.hours[0], max: SETTINGS_LIMITS.hours[1] }).withMessage(`El aviso de la cita sale de ${SETTINGS_LIMITS.hours[0]} a ${SETTINGS_LIMITS.hours[1]} horas antes.`),
  body("vaccineDays").isInt({ min: SETTINGS_LIMITS.days[0], max: SETTINGS_LIMITS.days[1] }).withMessage(`El aviso de la vacuna sale de ${SETTINGS_LIMITS.days[0]} a ${SETTINGS_LIMITS.days[1]} días antes.`),
  time("windowStart", "El inicio de la ventana"),
  time("windowEnd", "El fin de la ventana"),
  body("provider").optional({ values: "null" }).isString().isLength({ max: 20 }),
  body("credentials").optional({ values: "undefined" }).custom((value) => value === null || typeof value === "string" || typeof value === "object").withMessage("Las credenciales no son válidas.").bail().custom((value) => typeof value !== "string" || value.length <= 3000).withMessage("Las credenciales son demasiado largas."),
];

export const sendTestSchema = [body("channel").isIn(CHANNEL_VALUES).withMessage("Elige el canal que quieres probar.")];

export const paginationRemindersSchema = [
  ...paginationRules(),
  body("state").optional({ values: "falsy" }).isIn(Object.values(REMINDER_STATES)).withMessage("El estado no es válido."),
  body("type").optional({ values: "falsy" }).isIn(Object.values(REMINDER_TYPES)).withMessage("El tipo no es válido."),
  body("channel").optional({ values: "falsy" }).isIn(CHANNEL_VALUES).withMessage("El canal no es válido."),
  body("from").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha inicial no es válida."),
  body("to").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha final no es válida."),
];

export const listSourceSchema = [
  optionalIdRule(query, "aptId", "La cita"),
  optionalIdRule(query, "petId", "La mascota"),
  query("aptId").custom((value, { req }) => Boolean(value) !== Boolean(req.query.petId)).withMessage("Indica la cita o la mascota."),
];

export const reminderActionSchema = [requiredId(body, "remId", "El recordatorio"), transitionKeyRule];
