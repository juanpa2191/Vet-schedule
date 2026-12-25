// Recordatorios al propietario (ADR-0018, "Autorización"): ver, los tres perfiles; reenviar un fallido y
// no enviar un pendiente, Administrador y Auxiliar; la configuración, la prueba y "Revisar ahora", el
// Administrador.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { listSourceSchema, paginationRemindersSchema, reminderActionSchema, saveSettingsSchema, sendTestSchema } from "./reminders.validation.js";
import {
  getSettingsController,
  listSourceController,
  paginationRemindersController,
  recentFailedController,
  resendController,
  runNowController,
  saveSettingsController,
  sendTestController,
  skipController,
} from "./reminders.controller.js";

const P = PERMISSIONS.clinical.reminders;
const routes = express.Router();

routes.get("/get_settings", verifyToken, requirePermission(P.settings), getSettingsController);
routes.put("/save_settings", verifyToken, requirePermission(P.settings), saveSettingsSchema, validate, saveSettingsController);
routes.post("/send_test", verifyToken, requirePermission(P.settings), sendTestSchema, validate, sendTestController);
routes.post("/run_now", verifyToken, requirePermission(P.settings), runNowController);
routes.post("/pagination_reminders", verifyToken, requirePermission(P.view), paginationRemindersSchema, validate, paginationRemindersController);
routes.get("/list_source_reminders", verifyToken, requirePermission(P.view), listSourceSchema, validate, listSourceController);
routes.get("/recent_failed", verifyToken, requirePermission(P.resend), recentFailedController);
routes.put("/resend_reminder", verifyToken, requirePermission(P.resend), reminderActionSchema, validate, resendController);
routes.put("/skip_reminder", verifyToken, requirePermission(P.resend), reminderActionSchema, validate, skipController);

export default routes;
