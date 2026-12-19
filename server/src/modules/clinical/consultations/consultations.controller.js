import * as service from "./consultations.service.js";
import { closeConsultationWithControl } from "../appointments/appointments.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { CONSULTATION_FIELDS } from "./consultationsTerms.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const content = (body) => ({
  ...Object.fromEntries(CONSULTATION_FIELDS.map((definition) => [definition.field, body[definition.field]])),
  exams: body.exams ?? [],
});
const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;

export const getConsultationController = handle(async (req, ctx) => ({ body: await service.getConsultation(req.query.clrId, ctx) }));

export const saveConsultationController = handle(async (req, ctx) => {
  const { clrId, petId, vetId, attendedAt } = req.body;
  const body = await service.saveConsultation({ clrId: clrId || null, petId, vetId, attendedAt, ...content(req.body), ctx, idempotencyKey: key(req) });
  return { status: clrId ? 200 : 201, body };
});

// Con `control`, la operación es de la agenda, dueña de la transacción que cierra y agenda (ADR-0013).
export const closeConsultationController = handle(async (req, ctx) => {
  const { clrId, control } = req.body;
  const body = control
    ? await closeConsultationWithControl({ clrId, control, ctx, idempotencyKey: key(req) })
    : await service.closeConsultation({ clrId, ctx, idempotencyKey: key(req) });
  return { body };
});

export const correctConsultationController = handle(async (req, ctx) => ({
  body: await service.correctConsultation({ clrId: req.body.clrId, correctionReason: req.body.correctionReason, ...content(req.body), ctx, idempotencyKey: key(req) }),
}));

export const getPetWeightHistoryController = handle(async (req, ctx) => ({ body: await service.getPetWeightHistory(req.query.petId, ctx) }));
