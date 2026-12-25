// Consulta (ADR-0010). Sin eliminar: un error se anula desde la historia (ADR-0009).
import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { closeConsultationSchema, correctConsultationSchema, getConsultationSchema, getPetWeightHistorySchema, saveConsultationSchema } from "./consultations.validation.js";
import {
  closeConsultationController,
  correctConsultationController,
  getConsultationController,
  getPetWeightHistoryController,
  saveConsultationController,
} from "./consultations.controller.js";

const P = PERMISSIONS.clinical.consultations;
const APPOINTMENTS = PERMISSIONS.clinical.appointments;
const routes = express.Router();

routes.get("/get_consultation", verifyToken, requirePermission(P.view), getConsultationSchema, validate, getConsultationController);
routes.post(
  "/save_consultation",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.clrId) ? P.create : P.edit)),
  saveConsultationSchema,
  validate,
  saveConsultationController
);
// Cerrar con control agenda una cita: exige además agendar (CROSS_MODULE_OPERATION, regla 8).
routes.put(
  "/close_consultation",
  verifyToken,
  requirePermission(P.close),
  requirePermission((req) => (req.body.control ? APPOINTMENTS.create : P.close)),
  requirePermission((req) => (req.body.control?.outsideHours === true ? APPOINTMENTS.outsideHours : P.close)),
  closeConsultationSchema,
  validate,
  closeConsultationController
);
routes.put("/correct_consultation", verifyToken, requirePermission(P.correct), correctConsultationSchema, validate, correctConsultationController);
routes.get("/get_pet_weight_history", verifyToken, requirePermission(P.view), getPetWeightHistorySchema, validate, getPetWeightHistoryController);

export default routes;
