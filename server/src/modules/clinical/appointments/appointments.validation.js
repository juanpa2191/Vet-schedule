// Validación de la agenda (ADR-0013, "Validaciones"): ids, fechas ISO, tipo, topes de texto y motivo de
// cancelación. Lo que depende de la BD o de la hora de la clínica (cruces, mismo día, mascota viva,
// estado) va en el service.
import { body, header, query } from "express-validator";
import { idempotencyKeyRule, isNewRecord, optionalIdRule, requiredId } from "../../../common/utils/validation.utils.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { vaccinationContentRules } from "../vaccinations/vaccinations.validation.js";
import { dewormingContentRules } from "../dewormings/dewormings.validation.js";
import {
  APPOINTMENT_STATES,
  APPOINTMENT_TYPES,
  CANCEL_REASON_MAX,
  CANCEL_REASON_MIN,
  isValidCancelReason,
  WALK_IN_REASON_MAX,
  WALK_IN_REASON_MIN,
} from "./appointmentsTerms.js";

const isCreate = (req) => isNewRecord(req.body.aptId);
const transitionKeyRule = header(IDEMPOTENCY_HEADER).optional().isUUID().withMessage("El encabezado Idempotency-Key debe ser un UUID.");
const isoRule = (location, field, label, { optional = false } = {}) => {
  const chain = location(field);
  return (optional ? chain.optional({ values: "falsy" }) : chain).isISO8601({ strict: true }).withMessage(`${label} no es válida.`);
};

export const getAppointmentsSchema = [
  isoRule(query, "from", "La fecha inicial"),
  isoRule(query, "to", "La fecha final"),
  optionalIdRule(query, "vetId", "El veterinario"),
  optionalIdRule(query, "petId", "La mascota"),
  query("states")
    .optional({ values: "falsy" })
    .customSanitizer((value) => String(value).split(","))
    .custom((states) => states.every((state) => Object.values(APPOINTMENT_STATES).includes(state)))
    .withMessage("Estado de cita inválido."),
];

export const getAppointmentSchema = [requiredId(query, "aptId", "La cita")];

export const getPetUpcomingAppointmentsSchema = [requiredId(query, "petId", "La mascota")];

export const saveAppointmentSchema = [
  optionalIdRule(body, "aptId", "La cita"),
  body("petId").if((_value, { req }) => isCreate(req)).custom((value) => Boolean(value)).withMessage("Falta la mascota."),
  optionalIdRule(body, "petId", "La mascota"),
  requiredId(body, "vetId", "El veterinario"),
  body("type").isIn(APPOINTMENT_TYPES).withMessage("El tipo de cita no es válido."),
  isoRule(body, "start", "La hora de inicio"),
  isoRule(body, "end", "La hora de fin", { optional: true }),
  body("reason").optional({ values: "null" }).isString().trim().isLength({ max: 300 }).withMessage("El motivo admite hasta 300 caracteres."),
  body("comments").optional({ values: "null" }).isString().trim().isLength({ max: 1000 }).withMessage("Los comentarios admiten hasta 1000 caracteres."),
  body("outsideHours").optional({ values: "null" }).isBoolean({ strict: true }).withMessage("La marca de fuera de horario no es válida."),
  idempotencyKeyRule(isCreate),
];

export const transitionAppointmentSchema = [requiredId(body, "aptId", "La cita"), transitionKeyRule];

export const cancelAppointmentSchema = [
  requiredId(body, "aptId", "La cita"),
  body("reason").custom(isValidCancelReason).withMessage(`El motivo de la cancelación debe tener entre ${CANCEL_REASON_MIN} y ${CANCEL_REASON_MAX} caracteres.`),
  transitionKeyRule,
];

// Sala de espera (ADR-0022, "Validaciones").
const urgentRule = body("urgent").optional({ values: "null" }).isBoolean({ strict: true }).withMessage("La marca de urgente no es válida.");

export const checkInAppointmentSchema = [requiredId(body, "aptId", "La cita"), urgentRule, transitionKeyRule];

export const setUrgentAppointmentSchema = [
  requiredId(body, "aptId", "La cita"),
  body("urgent").isBoolean({ strict: true }).withMessage("La marca de urgente no es válida."),
  transitionKeyRule,
];

export const walkInAppointmentSchema = [
  requiredId(body, "petId", "La mascota"),
  requiredId(body, "vetId", "El veterinario"),
  body("type").isIn(APPOINTMENT_TYPES).withMessage("El tipo de cita no es válido."),
  body("reason")
    .isString()
    .trim()
    .isLength({ min: WALK_IN_REASON_MIN, max: WALK_IN_REASON_MAX })
    .withMessage(`El motivo debe tener entre ${WALK_IN_REASON_MIN} y ${WALK_IN_REASON_MAX} caracteres.`),
  urgentRule,
  idempotencyKeyRule(() => true),
];

export const listWaitingRoomSchema = [optionalIdRule(query, "vetId", "El veterinario")];

/** Corre las reglas de la vacunación solo cuando viene una (sus errores quedan para `validate`). */
const vaccinationRules = vaccinationContentRules("vaccination.");
const whenVaccination = async (req, _res, next) => {
  try {
    if (req.body.vaccination) for (const rule of vaccinationRules) await rule.run(req);
    return next();
  } catch (err) {
    return next(err);
  }
};

/** Corre las reglas de la desparasitación solo cuando viene una. */
const dewormingRules = dewormingContentRules("deworming.");
const whenDeworming = async (req, _res, next) => {
  try {
    if (req.body.deworming) for (const rule of dewormingRules) await rule.run(req);
    return next();
  } catch (err) {
    return next(err);
  }
};

/**
 * Atender: con `vaccination` crea la vacunación y con `deworming` la desparasitación (sus mismas reglas);
 * sin ninguna, una consulta abierta. Las dos a la vez no.
 */
export const attendAppointmentSchema = [
  requiredId(body, "aptId", "La cita"),
  body("vaccination").optional({ values: "null" }).isObject().withMessage("La vacunación no es válida."),
  body("deworming").optional({ values: "null" }).isObject().withMessage("La desparasitación no es válida."),
  body("deworming").custom((value, { req }) => !(value && req.body.vaccination)).withMessage("Atiende con una vacunación o con una desparasitación, no con las dos."),
  whenVaccination,
  whenDeworming,
  transitionKeyRule,
];

/** El control que agenda el cierre de una consulta (ADR-0010, decisión 5). */
export const consultationControlRules = [
  body("control").optional({ values: "null" }).isObject().withMessage("El control no es válido."),
  body("control.start").if(body("control").exists({ values: "null" })).isISO8601({ strict: true }).withMessage("La hora del control no es válida."),
  body("control.end").if(body("control").exists({ values: "null" })).optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("La hora de fin del control no es válida."),
  optionalIdRule(body, "control.vetId", "El veterinario del control"),
  body("control.comments").optional({ values: "null" }).isString().trim().isLength({ max: 1000 }).withMessage("Los comentarios admiten hasta 1000 caracteres."),
  body("control.outsideHours").optional({ values: "null" }).isBoolean({ strict: true }).withMessage("La marca de fuera de horario no es válida."),
];
