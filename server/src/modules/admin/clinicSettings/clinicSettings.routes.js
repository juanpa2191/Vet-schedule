import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { saveClinicSettingsSchema } from "./clinicSettings.validation.js";
import { getClinicSettingsController, saveClinicSettingsController } from "./clinicSettings.controller.js";

const P = PERMISSIONS.admin.clinicSettings;
const routes = express.Router();

routes.get("/get_clinic_settings", verifyToken, requirePermission(P.view), getClinicSettingsController);
routes.put("/save_clinic_settings", verifyToken, requirePermission(P.edit), saveClinicSettingsSchema, validate, saveClinicSettingsController);

export default routes;
