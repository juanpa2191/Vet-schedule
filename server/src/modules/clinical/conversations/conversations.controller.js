import * as service from "./conversations.service.js";
import { logger } from "../../../common/configs/logger.config.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { fileExists, readFileStream } from "../../../common/services/fileStorage.service.js";
import { notFound } from "../../../common/utils/httpError.utils.js";
import { fileResponseHeaders } from "../attachments/attachmentsTerms.js";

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

const FILE_NAMES = Object.freeze({ IMAGE: "foto-whatsapp", DOCUMENT: "documento-whatsapp", AUDIO: "nota-de-voz-whatsapp" });

/**
 * Entrega el archivo de un mensaje recibido como los adjuntos (ADR-0023, "Seguridad"; ADR-0020,
 * decisión 10): solo con la sesión, nosniff, sin caché, sandbox y nombre limpio. Sin archivo en el
 * disco, 404 y log.
 */
export const messageFileController = async (req, res, next) => {
  try {
    const row = await service.getMessageFileRow(req.query.cmsId, auditContext(req));
    if (!(await fileExists(row.cms_file_key))) {
      logger.error(`[conversations] archivo no disponible en el disco: ${row.cms_id}`);
      throw notFound("Archivo no disponible.");
    }
    res.set(fileResponseHeaders({ mime: row.cms_file_mime, size: row.cms_file_size, originalName: row.cms_file_name || FILE_NAMES[row.cms_type] || "archivo", download: req.query.download === true }));
    await new Promise((resolve, reject) => {
      const stream = readFileStream(row.cms_file_key);
      stream.on("error", reject);
      res.on("finish", resolve);
      res.on("close", resolve);
      stream.pipe(res);
    });
    return undefined;
  } catch (err) {
    if (res.headersSent) {
      logger.error(`[conversations] la descarga se cortó: ${err.message}`);
      return res.destroy(err);
    }
    return next(err);
  }
};

export const paginationConversationsController = handle(async (req, ctx) => ({
  body: await service.paginationConversations({ tab: req.body.tab || null, search: req.body.search, first: req.body.first, rows: req.body.rows, page: req.body.page, limit: req.body.limit }, ctx),
}));

export const getConversationController = handle(async (req, ctx) => ({ body: await service.getConversation(req.query.cnvId, ctx) }));

export const unreadCountController = handle(async (_req, ctx) => ({ body: await service.getUnreadCount(ctx) }));

export const findConversationController = handle(async (req, ctx) => ({ body: await service.findConversation({ ownId: req.query.ownId || null, petId: req.query.petId || null }, ctx) }));

export const assigneesSelectController = handle(async (_req, ctx) => ({ body: await service.getAssigneesSelect(ctx) }));

export const sendMessageController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.sendMessage({ cnvId: req.body.cnvId, text: req.body.text, ctx, idempotencyKey: key(req) }),
}));

export const sendResumeTemplateController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.sendResumeTemplate({ cnvId: req.body.cnvId, ctx, idempotencyKey: key(req) }),
}));

export const retryMessageController = handle(async (req, ctx) => ({ body: await service.retryMessage({ cmsId: req.body.cmsId, ctx }) }));

export const linkConversationController = handle(async (req, ctx) => ({
  body: await service.linkConversation({ cnvId: req.body.cnvId, ownId: req.body.ownId ?? null, petId: Object.hasOwn(req.body, "petId") ? req.body.petId : undefined, ctx }),
}));

export const assignConversationController = handle(async (req, ctx) => ({ body: await service.assignConversation({ cnvId: req.body.cnvId, useId: req.body.useId ?? null, ctx }) }));

export const closeConversationController = handle(async (req, ctx) => ({ body: await service.closeConversation({ cnvId: req.body.cnvId, ctx }) }));

export const reopenConversationController = handle(async (req, ctx) => ({ body: await service.reopenConversation({ cnvId: req.body.cnvId, ctx }) }));

export const simulateInboundController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.simulateInbound({ from: req.body.from, name: req.body.name || null, text: req.body.text }, ctx),
}));

export const getAccountController = handle(async (_req, ctx) => ({ body: await service.getAccount(ctx) }));

export const connectAccountController = handle(async (req, ctx) => ({
  body: await service.connectAccount({ displayPhone: req.body.displayPhone, credentials: req.body.credentials, ctx }),
}));

export const disconnectAccountController = handle(async (_req, ctx) => ({ body: await service.disconnectAccount(ctx) }));
