import * as service from "./electronicDocuments.service.js";
import { auditContext } from "../../../common/services/audit.service.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

export const resendDocumentController = handle(async (req, ctx) => ({ body: await service.resendDocument({ edcId: req.body.edcId, ctx }) }));

export const getDocumentAlertsController = handle(async (_req, ctx) => ({ body: await service.getDocumentAlerts(ctx) }));
