// Adjuntos de la historia clínica (ADR-0020). Sin editar ni eliminar: un error se anula con motivo. La
// subida es multipart (upload.middleware) y va después de verifyToken y requirePermission: sin sesión
// ni permiso, el archivo no se lee.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { sanitizeInput } from "../../../common/middlewares/sanitize.middleware.js";
import { uploadSingleFile } from "../../../common/middlewares/upload.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { ATTACHMENT_MAX_BYTES, MESSAGES } from "./attachmentsTerms.js";
import { getAttachmentFileSchema, listAttachmentsSchema, uploadAttachmentSchema, voidAttachmentSchema } from "./attachments.validation.js";
import { getAttachmentFileController, listAttachmentsController, uploadAttachmentController, voidAttachmentController } from "./attachments.controller.js";

const P = PERMISSIONS.clinical.attachments;
const routes = express.Router();

export const attachmentUpload = uploadSingleFile({ maxBytes: ATTACHMENT_MAX_BYTES, sizeMessage: MESSAGES.size });

routes.post("/upload_attachment", verifyToken, requirePermission(P.upload), attachmentUpload, sanitizeInput, uploadAttachmentSchema, validate, uploadAttachmentController);
routes.get("/list_attachments", verifyToken, requirePermission(P.view), listAttachmentsSchema, validate, listAttachmentsController);
routes.get("/get_attachment_file", verifyToken, requirePermission(P.view), getAttachmentFileSchema, validate, getAttachmentFileController);
routes.put("/void_attachment", verifyToken, requirePermission(P.void), voidAttachmentSchema, validate, voidAttachmentController);

export default routes;
