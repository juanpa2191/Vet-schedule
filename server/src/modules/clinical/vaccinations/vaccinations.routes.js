// Vacunación (ADR-0011). Sin eliminar: un error se anula desde la historia (ADR-0009).
import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  closeVaccinationSchema,
  correctVaccinationSchema,
  getPetVaccinationsSchema,
  getVaccinationLotsSchema,
  getVaccinationCardPdfSchema,
  getVaccinationSchema,
  previewNextDoseSchema,
  saveVaccinationSchema,
} from "./vaccinations.validation.js";
import {
  closeVaccinationController,
  correctVaccinationController,
  getPetVaccinationsController,
  getVaccinationCardPdfController,
  getVaccinationController,
  getVaccinationLotsController,
  previewNextDoseController,
  saveVaccinationController,
} from "./vaccinations.controller.js";

const P = PERMISSIONS.clinical.vaccinations;
const routes = express.Router();

routes.get("/get_vaccination", verifyToken, requirePermission(P.view), getVaccinationSchema, validate, getVaccinationController);
routes.post(
  "/save_vaccination",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.clrId) ? P.create : P.edit)),
  saveVaccinationSchema,
  validate,
  saveVaccinationController
);
routes.put("/close_vaccination", verifyToken, requirePermission(P.close), closeVaccinationSchema, validate, closeVaccinationController);
routes.put("/correct_vaccination", verifyToken, requirePermission(P.correct), correctVaccinationSchema, validate, correctVaccinationController);
routes.get("/preview_next_dose", verifyToken, requirePermission(P.view), previewNextDoseSchema, validate, previewNextDoseController);
routes.get("/get_vaccination_lots", verifyToken, requirePermission(P.view), getVaccinationLotsSchema, validate, getVaccinationLotsController);
routes.get("/get_pet_vaccinations", verifyToken, requirePermission(P.view), getPetVaccinationsSchema, validate, getPetVaccinationsController);
routes.get("/get_vaccination_card_pdf", verifyToken, requirePermission(P.printCard), getVaccinationCardPdfSchema, validate, getVaccinationCardPdfController);

export default routes;
