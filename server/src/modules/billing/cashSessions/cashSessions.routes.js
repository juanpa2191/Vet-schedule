// Turnos de caja (ADR-0017, decisión 7): abrir, ingresos y egresos, cerrar con arqueo, consultar y PDF.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { addMovementSchema, closeSessionSchema, getSessionSchema, openSessionSchema, paginationSessionsSchema } from "./cashSessions.validation.js";
import {
  addMovementController,
  closeSessionController,
  getMySessionController,
  getSessionController,
  getSessionPdfController,
  openSessionController,
  paginationSessionsController,
} from "./cashSessions.controller.js";

const P = PERMISSIONS.billing.cash;
const ANY = [P.operate, P.manage];
const routes = express.Router();

routes.get("/get_my_cash_session", verifyToken, requirePermission(P.operate), getMySessionController);
routes.post("/pagination_cash_sessions", verifyToken, requirePermission(ANY), paginationSessionsSchema, validate, paginationSessionsController);
routes.get("/get_cash_session", verifyToken, requirePermission(ANY), getSessionSchema, validate, getSessionController);
routes.get("/get_cash_session_pdf", verifyToken, requirePermission(ANY), getSessionSchema, validate, getSessionPdfController);
routes.post("/open_cash_session", verifyToken, requirePermission(P.operate), openSessionSchema, validate, openSessionController);
routes.post("/create_cash_movement", verifyToken, requirePermission(P.operate), addMovementSchema, validate, addMovementController);
routes.put("/close_cash_session", verifyToken, requirePermission(ANY), closeSessionSchema, validate, closeSessionController);

export default routes;
