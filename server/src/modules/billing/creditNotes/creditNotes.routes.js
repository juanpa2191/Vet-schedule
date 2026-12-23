// Notas crédito (ADR-0017, decisión 13): corrigen una venta pagada; no se editan ni se anulan.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { createCreditNoteSchema } from "./creditNotes.validation.js";
import { createCreditNoteController } from "./creditNotes.controller.js";

const routes = express.Router();

routes.post("/create_credit_note", verifyToken, requirePermission(PERMISSIONS.billing.creditNotes.create), createCreditNoteSchema, validate, createCreditNoteController);

export default routes;
