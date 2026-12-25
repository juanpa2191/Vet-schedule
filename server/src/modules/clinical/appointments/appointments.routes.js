// Agenda (ADR-0013). Sin eliminar: una cita terminal queda como evidencia; un error se cancela.
import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  attendAppointmentSchema,
  cancelAppointmentSchema,
  getAppointmentSchema,
  getAppointmentsSchema,
  getPetUpcomingAppointmentsSchema,
  saveAppointmentSchema,
  transitionAppointmentSchema,
} from "./appointments.validation.js";
import {
  attendAppointmentController,
  cancelAppointmentController,
  confirmAppointmentController,
  getAppointmentController,
  getAppointmentsController,
  getPetUpcomingAppointmentsController,
  markNoShowAppointmentController,
  saveAppointmentController,
} from "./appointments.controller.js";

const P = PERMISSIONS.clinical.appointments;
const CLINICAL = PERMISSIONS.clinical;
const routes = express.Router();

routes.get("/get_appointments", verifyToken, requirePermission(P.view), getAppointmentsSchema, validate, getAppointmentsController);
routes.get("/get_appointment", verifyToken, requirePermission(P.view), getAppointmentSchema, validate, getAppointmentController);
routes.get("/get_pet_upcoming_appointments", verifyToken, requirePermission(P.view), getPetUpcomingAppointmentsSchema, validate, getPetUpcomingAppointmentsController);
routes.post(
  "/save_appointment",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.aptId) ? P.create : P.edit)),
  // Fuera de horario (urgencia) exige además su permiso (ADR-0019, decisión 6).
  requirePermission((req) => (req.body.outsideHours === true ? P.outsideHours : P.view)),
  saveAppointmentSchema,
  validate,
  saveAppointmentController
);
routes.put("/confirm_appointment", verifyToken, requirePermission(P.confirm), transitionAppointmentSchema, validate, confirmAppointmentController);
routes.put("/mark_no_show_appointment", verifyToken, requirePermission(P.noShow), transitionAppointmentSchema, validate, markNoShowAppointmentController);
routes.put("/cancel_appointment", verifyToken, requirePermission(P.cancel), cancelAppointmentSchema, validate, cancelAppointmentController);
// Atender crea un registro clínico: exige además el permiso de crearlo (CROSS_MODULE_OPERATION, regla 8).
routes.put(
  "/attend_appointment",
  verifyToken,
  requirePermission(P.attend),
  requirePermission((req) => {
    if (req.body.vaccination) return CLINICAL.vaccinations.create;
    return req.body.deworming ? CLINICAL.dewormings.create : CLINICAL.consultations.create;
  }),
  attendAppointmentSchema,
  validate,
  attendAppointmentController
);

export default routes;
