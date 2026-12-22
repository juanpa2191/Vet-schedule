// /api/platform/clinics (ADR-0015, decisión 4). Además del permiso, la sesión debe ser de la clínica
// Plataforma (requirePlatform): un permiso asignado por error a otra clínica no abre esta área.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { requirePlatform } from "../../../common/middlewares/requirePlatform.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { changeStatusClinicSchema, createClinicSchema, getClinicSchema, paginationClinicsSchema, updateClinicSchema } from "./clinics.validation.js";
import {
  changeStatusClinicController,
  createClinicController,
  getClinicController,
  paginationClinicsController,
  updateClinicController,
} from "./clinics.controller.js";

const P = PERMISSIONS.platform.clinics;
const routes = express.Router();

routes.post("/pagination_clinics", verifyToken, requirePlatform, requirePermission(P.view), paginationClinicsSchema, validate, paginationClinicsController);
routes.get("/get_clinic", verifyToken, requirePlatform, requirePermission(P.view), getClinicSchema, validate, getClinicController);
routes.post("/create_clinic", verifyToken, requirePlatform, requirePermission(P.create), createClinicSchema, validate, createClinicController);
routes.put("/update_clinic", verifyToken, requirePlatform, requirePermission(P.edit), updateClinicSchema, validate, updateClinicController);
routes.put("/change_status_clinic", verifyToken, requirePlatform, requirePermission(P.suspend), changeStatusClinicSchema, validate, changeStatusClinicController);

export default routes;
