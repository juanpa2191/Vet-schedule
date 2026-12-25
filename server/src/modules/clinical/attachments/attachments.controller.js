import * as service from "./attachments.service.js";
import { logger } from "../../../common/configs/logger.config.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { hasEffectivePermission } from "../../../common/services/effectivePermissions.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { fileExists, readFileStream } from "../../../common/services/fileStorage.service.js";
import { notFound } from "../../../common/utils/httpError.utils.js";
import { fileResponseHeaders, MESSAGES } from "./attachmentsTerms.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;
const canSeeVoided = (req) => hasEffectivePermission(req.user, PERMISSIONS.clinical.attachments.void);

/**
 * Entrega el archivo de una fila (ADR-0020, decisión 10): nunca como estático, con nosniff, sin caché,
 * nombre limpio y sandbox. Si la fila no tiene archivo en el disco, 404 "Archivo no disponible." y log.
 */
export const sendStoredFile = async (res, row, { download = false } = {}) => {
  if (!(await fileExists(row.att_storage_key))) {
    logger.error(`[attachments] archivo no disponible en el disco: ${row.att_id}`);
    throw notFound(MESSAGES.unavailable);
  }
  res.set(fileResponseHeaders({ mime: row.att_mime, size: row.att_size, originalName: row.att_original_name, download }));
  await new Promise((resolve, reject) => {
    const stream = readFileStream(row.att_storage_key);
    stream.on("error", reject);
    res.on("finish", resolve);
    res.on("close", resolve);
    stream.pipe(res);
  });
};

const sendFile = (load) => async (req, res, next) => {
  try {
    const row = await load(req, auditContext(req));
    return await sendStoredFile(res, row, { download: req.query.download === true });
  } catch (err) {
    if (res.headersSent) {
      logger.error(`[attachments] la descarga se cortó: ${err.message}`);
      return res.destroy(err);
    }
    return next(err);
  }
};

const uploadFields = (req) => ({
  petId: req.body.petId,
  clrId: req.body.clrId || null,
  category: req.body.category,
  title: req.body.title || null,
  takenOn: req.body.takenOn || null,
});

export const uploadAttachmentController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.uploadAttachment({ ...uploadFields(req), file: req.file, ctx, idempotencyKey: key(req) }),
}));

export const listAttachmentsController = handle(async (req, ctx) => ({
  body: await service.listAttachments(
    { petId: req.query.petId, clrId: req.query.clrId, category: req.query.category, includeVoided: req.query.includeVoided === true, page: req.query.page, limit: req.query.limit },
    ctx,
    { canSeeVoided: await canSeeVoided(req) }
  ),
}));

export const getAttachmentFileController = sendFile(async (req, ctx) => service.getAttachmentFileRow(req.query.attId, ctx, { canSeeVoided: await canSeeVoided(req) }));

export const voidAttachmentController = handle(async (req, ctx) => ({ body: await service.voidAttachment({ attId: req.body.attId, reason: req.body.reason, ctx }) }));

// — Foto de la mascota: rutas de clinical/pets, con el permiso de editar o ver la mascota. —

export const savePetPhotoController = handle(async (req, ctx) => ({ body: await service.savePetPhoto({ petId: req.body.petId, file: req.file, ctx, idempotencyKey: key(req) }) }));

export const getPetPhotoController = sendFile((req, ctx) => service.getPetPhotoRow(req.query.petId, ctx));
