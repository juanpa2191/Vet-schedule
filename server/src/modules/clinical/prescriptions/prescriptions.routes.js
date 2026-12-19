// Fórmula médica (ADR-0012). Sin eliminar: un error se anula desde la historia (ADR-0009).
import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  closePrescriptionSchema,
  correctPrescriptionSchema,
  getPrescriptionOriginsSchema,
  getPrescriptionPdfSchema,
  getPrescriptionSchema,
  savePrescriptionSchema,
} from "./prescriptions.validation.js";
import {
  closePrescriptionController,
  correctPrescriptionController,
  getPrescriptionController,
  getPrescriptionOriginsController,
  getPrescriptionPdfController,
  savePrescriptionController,
} from "./prescriptions.controller.js";

const P = PERMISSIONS.clinical.prescriptions;
const routes = express.Router();

routes.get("/get_prescription", verifyToken, requirePermission(P.view), getPrescriptionSchema, validate, getPrescriptionController);
routes.post(
  "/save_prescription",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.clrId) ? P.create : P.edit)),
  savePrescriptionSchema,
  validate,
  savePrescriptionController
);
routes.put("/close_prescription", verifyToken, requirePermission(P.close), closePrescriptionSchema, validate, closePrescriptionController);
routes.put("/correct_prescription", verifyToken, requirePermission(P.correct), correctPrescriptionSchema, validate, correctPrescriptionController);
routes.get("/get_prescription_pdf", verifyToken, requirePermission(P.print), getPrescriptionPdfSchema, validate, getPrescriptionPdfController);
routes.get("/get_prescription_origins", verifyToken, requirePermission(P.view), getPrescriptionOriginsSchema, validate, getPrescriptionOriginsController);

export default routes;
