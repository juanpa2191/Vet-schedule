import * as service from "./owners.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const OWNER_FIELDS = ["documentType", "documentNumber", "name", "mobile", "email", "phone", "address", "city", "contactName", "contactPhone", "personType", "munId"];
const consentInput = ({ method, acceptedAt, channels }) => ({ method, acceptedAt: acceptedAt || null, channels: channels ?? {} });

export const paginationOwnersController = handle(async (req, ctx) => ({ body: await service.paginationOwners(req.body, ctx) }));

export const getOwnerController = handle(async (req, ctx) => ({ body: await service.getOwner(req.query.ownId, ctx) }));

export const getOwnersSelectController = handle(async (req, ctx) => ({
  body: await service.getOwnersSelect({ search: req.query.search, includeId: req.query.includeId }, ctx),
}));

export const saveOwnerController = handle(async (req, ctx) => {
  const { ownId, consent } = req.body;
  const input = Object.fromEntries(OWNER_FIELDS.map((field) => [field, req.body[field]]));
  const body = await service.saveOwner({
    ownId: ownId || null,
    ...input,
    consent: ownId ? null : consentInput(consent ?? {}),
    ctx,
    idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null,
  });
  return { status: ownId ? 200 : 201, body };
});

export const saveConsentController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.saveConsent({ ownId: req.body.ownId, consent: consentInput(req.body), ctx }),
}));

export const revokeConsentController = handle(async (req, ctx) => ({ body: await service.revokeConsent({ ownId: req.body.ownId, reason: req.body.reason, ctx }) }));

export const changeStatusOwnerController = handle(async (req, ctx) => ({
  body: await service.changeStatusOwner({ ownId: req.body.ownId, staId: req.body.staId, ctx }),
}));

export const deleteOwnerController = handle(async (req, ctx) => ({ body: await service.deleteOwner({ ownId: req.body.ownId, ctx }) }));
