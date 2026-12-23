// Documentos electrónicos (ADR-0017, decisión 12): reenviar al proveedor y avisos del inicio.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { resendDocumentSchema } from "./electronicDocuments.validation.js";
import { getDocumentAlertsController, resendDocumentController } from "./electronicDocuments.controller.js";

const P = PERMISSIONS.billing;
const routes = express.Router();

routes.get("/get_document_alerts", verifyToken, requirePermission(P.sales.view), getDocumentAlertsController);
routes.put("/resend_document", verifyToken, requirePermission(P.documents.resend), resendDocumentSchema, validate, resendDocumentController);

export default routes;
