import * as service from "./dewormings.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { DEWORMING_FIELDS } from "./dewormingsTerms.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const content = (body) => Object.fromEntries(DEWORMING_FIELDS.map(({ field }) => [field, body[field]]));
const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;

export const getDewormingController = handle(async (req, ctx) => ({ body: await service.getDeworming(req.query.clrId, ctx) }));

export const saveDewormingController = handle(async (req, ctx) => {
  const { clrId, petId, vetId, attendedAt } = req.body;
  const body = await service.saveDeworming({ clrId: clrId || null, petId, vetId, attendedAt, ...content(req.body), ctx, idempotencyKey: key(req) });
  return { status: clrId ? 200 : 201, body };
});

export const closeDewormingController = handle(async (req, ctx) => ({ body: await service.closeDeworming({ clrId: req.body.clrId, ctx, idempotencyKey: key(req) }) }));

export const correctDewormingController = handle(async (req, ctx) => ({
  body: await service.correctDeworming({ clrId: req.body.clrId, correctionReason: req.body.correctionReason, ...content(req.body), ctx, idempotencyKey: key(req) }),
}));

export const previewNextDateController = handle(async (req, ctx) => ({
  body: await service.previewNextDate({ type: req.query.type, attendedAt: req.query.attendedAt }, ctx),
}));

export const getDewormingLotsController = handle(async (req, ctx) => ({ body: await service.getDewormingLots({ attendedAt: req.query.attendedAt }, ctx) }));

export const getPetDewormingsController = handle(async (req, ctx) => ({ body: await service.getPetDewormings(req.query.petId, ctx) }));
