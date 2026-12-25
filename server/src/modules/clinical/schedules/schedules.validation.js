// Validación del horario de atención (ADR-0019, "Validaciones"): forma de los tramos, fechas y motivos.
// Lo que depende de la BD o del día de la clínica (cruces, fecha pasada, veterinario de la clínica) va en
// el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, requiredId } from "../../../common/utils/validation.utils.js";
import { isDateOnly } from "../../../common/utils/date.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { isTime, isValidReason, MAX_RANGES_PER_DAY, REASON_MAX, REASON_MIN, WEEKDAYS } from "./schedulesTerms.js";

const always = () => true;
const MAX_RANGES = WEEKDAYS.length * MAX_RANGES_PER_DAY;
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");
const timeRule = (field, label) => body(field).custom(isTime).withMessage(`${label} va en formato HH:MM, en pasos de 5 minutos.`);
const reasonRule = body("reason").custom(isValidReason).withMessage(`El motivo debe tener entre ${REASON_MIN} y ${REASON_MAX} caracteres.`);

const hoursRules = (min) => [
  body("hours").isArray({ min, max: MAX_RANGES }).withMessage(min ? "Agrega al menos un tramo de atención." : "El horario no es válido."),
  body("hours.*.weekday").isInt().toInt().custom((value) => WEEKDAYS.includes(value)).withMessage("El día del horario no es válido."),
  timeRule("hours.*.open", "La hora de apertura"),
  timeRule("hours.*.close", "La hora de cierre"),
];

export const saveClinicHoursSchema = hoursRules(1);

export const listClosuresSchema = [query("from").optional({ values: "falsy" }).custom(isDateOnly).withMessage("La fecha inicial no es válida.")];

export const createClosureSchema = [
  body("date").custom(isDateOnly).withMessage("La fecha del cierre no es válida."),
  body("open").optional({ values: "falsy" }).custom(isTime).withMessage("La hora de inicio va en formato HH:MM, en pasos de 5 minutos."),
  body("close").optional({ values: "falsy" }).custom(isTime).withMessage("La hora de fin va en formato HH:MM, en pasos de 5 minutos."),
  reasonRule,
  idempotencyKeyRule(always),
];

export const deleteClosureSchema = [requiredId(body, "cclId", "El cierre"), transitionKeyRule];

export const getVetScheduleSchema = [requiredId(query, "vetId", "El veterinario")];

export const saveVetHoursSchema = [requiredId(body, "vetId", "El veterinario"), ...hoursRules(0)];

export const createAbsenceSchema = [
  requiredId(body, "vetId", "El veterinario"),
  body("start").isISO8601({ strict: true }).withMessage("El inicio de la ausencia no es válido."),
  body("end").isISO8601({ strict: true }).withMessage("El fin de la ausencia no es válido."),
  reasonRule,
  idempotencyKeyRule(always),
];

export const deleteAbsenceSchema = [requiredId(body, "vabId", "La ausencia"), transitionKeyRule];

export const listFreeSlotsSchema = [
  requiredId(query, "vetId", "El veterinario"),
  query("date").custom(isDateOnly).withMessage("La fecha no es válida."),
  query("minutes").isInt({ min: 5, max: 480 }).withMessage("La duración va de 5 minutos a 8 horas."),
];

export const getHolidaysSchema = [query("year").optional({ values: "falsy" }).isInt({ min: 2000, max: 2100 }).withMessage("El año no es válido.")];
