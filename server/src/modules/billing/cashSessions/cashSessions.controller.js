import * as service from "./cashSessions.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { hasEffectivePermission } from "../../../common/services/effectivePermissions.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";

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
const money = (value) => String(value).trim().replace(",", ".");
const text = (value) => (typeof value === "string" ? value.trim() : value);
/** ¿Puede ver todos los turnos y cerrar el de otra persona? */
const canManage = (req) => hasEffectivePermission(req.user, PERMISSIONS.billing.cash.manage);

export const getMySessionController = handle(async (_req, ctx) => ({ body: await service.getMySession(ctx) }));

export const getSessionController = handle(async (req, ctx) => ({ body: await service.getSession({ cshId: req.query.cshId, canManage: await canManage(req) }, ctx) }));

export const paginationSessionsController = handle(async (req, ctx) => ({
  body: await service.paginationSessions({ ...req.body, canManage: await canManage(req) }, ctx),
}));

export const openSessionController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.openSession({ openingAmount: money(req.body.openingAmount), ctx, idempotencyKey: key(req) }),
}));

export const addMovementController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.addMovement({ cshId: req.body.cshId, type: req.body.type, amount: money(req.body.amount), reason: text(req.body.reason), ctx, idempotencyKey: key(req) }),
}));

export const closeSessionController = handle(async (req, ctx) => ({
  body: await service.closeSession({
    cshId: req.body.cshId,
    countedAmount: money(req.body.countedAmount),
    reason: text(req.body.reason) || null,
    asManager: await canManage(req),
    ctx,
    idempotencyKey: key(req),
  }),
}));

export const getSessionPdfController = async (req, res, next) => {
  try {
    const { buffer, fileName } = await service.getSessionPdf({ cshId: req.query.cshId, canManage: await canManage(req) }, auditContext(req));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};
