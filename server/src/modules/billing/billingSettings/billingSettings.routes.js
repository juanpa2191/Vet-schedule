// Configuración de facturación de la clínica (ADR-0017): datos fiscales, modo, numeración y proveedor.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { saveCredentialsSchema, saveResolutionSchema, saveSettingsSchema } from "./billingSettings.validation.js";
import {
  getSettingsController,
  saveCredentialsController,
  saveResolutionController,
  saveSettingsController,
  testConnectionController,
} from "./billingSettings.controller.js";

const P = PERMISSIONS.billing.settings;
const routes = express.Router();

routes.get("/get_billing_settings", verifyToken, requirePermission(P.view), getSettingsController);
routes.put("/save_billing_settings", verifyToken, requirePermission(P.edit), saveSettingsSchema, validate, saveSettingsController);
routes.put("/save_provider_credentials", verifyToken, requirePermission(P.edit), saveCredentialsSchema, validate, saveCredentialsController);
routes.post("/test_provider_connection", verifyToken, requirePermission(P.edit), testConnectionController);
routes.post("/create_resolution", verifyToken, requirePermission(P.edit), saveResolutionSchema, validate, saveResolutionController);

export default routes;
