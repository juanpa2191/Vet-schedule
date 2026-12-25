// Desparasitación (ADR-0021). Sin eliminar: un error se anula desde la historia (ADR-0009).
import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  closeDewormingSchema,
  correctDewormingSchema,
  getDewormingLotsSchema,
  getDewormingSchema,
  getPetDewormingsSchema,
  previewNextDateSchema,
  saveDewormingSchema,
} from "./dewormings.validation.js";
import {
  closeDewormingController,
  correctDewormingController,
  getDewormingController,
  getDewormingLotsController,
  getPetDewormingsController,
  previewNextDateController,
  saveDewormingController,
} from "./dewormings.controller.js";

const P = PERMISSIONS.clinical.dewormings;
const routes = express.Router();

routes.get("/get_deworming", verifyToken, requirePermission(P.view), getDewormingSchema, validate, getDewormingController);
routes.post(
  "/save_deworming",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.clrId) ? P.create : P.edit)),
  saveDewormingSchema,
  validate,
  saveDewormingController
);
routes.put("/close_deworming", verifyToken, requirePermission(P.close), closeDewormingSchema, validate, closeDewormingController);
routes.put("/correct_deworming", verifyToken, requirePermission(P.correct), correctDewormingSchema, validate, correctDewormingController);
routes.get("/preview_next_date", verifyToken, requirePermission(P.view), previewNextDateSchema, validate, previewNextDateController);
routes.get("/get_deworming_lots", verifyToken, requirePermission(P.view), getDewormingLotsSchema, validate, getDewormingLotsController);
routes.get("/get_pet_dewormings", verifyToken, requirePermission(P.view), getPetDewormingsSchema, validate, getPetDewormingsController);

export default routes;
