import * as service from "./billingSettings.service.js";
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

const text = (value) => (typeof value === "string" ? value.trim() : value);

export const getSettingsController = handle(async (_req, ctx) => ({ body: await service.getSettings(ctx) }));

export const saveSettingsController = handle(async (req, ctx) => {
  const { mode, legalName, personType, vatResponsible, taxResponsibilities, munId, address, email, provider } = req.body;
  return {
    body: await service.saveSettings({
      input: { mode, legalName: text(legalName), personType, vatResponsible, taxResponsibilities, munId, address: text(address), email: text(email), provider },
      ctx,
    }),
  };
});

export const saveCredentialsController = handle(async (req, ctx) => ({ body: await service.saveCredentials({ credentials: req.body.credentials ?? null, ctx }) }));

export const testConnectionController = handle(async (_req, ctx) => ({ body: await service.testConnection(ctx) }));

export const saveResolutionController = handle(async (req, ctx) => {
  const { docType, resolutionNumber, prefix, from, to, validFrom, validTo, technicalKey } = req.body;
  const body = await service.saveResolution({
    input: {
      docType,
      resolutionNumber: text(resolutionNumber) || null,
      prefix,
      from,
      to,
      validFrom: validFrom || null,
      validTo: validTo || null,
      technicalKey: text(technicalKey) || null,
    },
    ctx,
    idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null,
  });
  return { status: 201, body };
});
