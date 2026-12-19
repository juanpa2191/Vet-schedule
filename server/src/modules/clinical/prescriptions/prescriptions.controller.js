import * as service from "./prescriptions.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { PRESCRIPTION_FIELDS } from "./prescriptionsTerms.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const content = (body) => ({ ...Object.fromEntries(PRESCRIPTION_FIELDS.map(({ field }) => [field, body[field]])), items: body.items ?? [] });
const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;

export const getPrescriptionController = handle(async (req, ctx) => ({ body: await service.getPrescription(req.query.clrId, ctx) }));

export const savePrescriptionController = handle(async (req, ctx) => {
  const { clrId, petId, vetId, attendedAt } = req.body;
  const body = await service.savePrescription({ clrId: clrId || null, petId, vetId, attendedAt, ...content(req.body), ctx, idempotencyKey: key(req) });
  return { status: clrId ? 200 : 201, body };
});

export const closePrescriptionController = handle(async (req, ctx) => ({ body: await service.closePrescription({ clrId: req.body.clrId, ctx, idempotencyKey: key(req) }) }));

export const correctPrescriptionController = handle(async (req, ctx) => ({
  body: await service.correctPrescription({ clrId: req.body.clrId, correctionReason: req.body.correctionReason, ...content(req.body), ctx, idempotencyKey: key(req) }),
}));

export const getPrescriptionOriginsController = handle(async (req, ctx) => ({ body: await service.getPrescriptionOrigins(req.query.petId, ctx) }));

/** El PDF viaja como archivo; no se guarda ni pasa por caché. */
export const getPrescriptionPdfController = async (req, res, next) => {
  try {
    const { buffer, fileName } = await service.getPrescriptionPdf(req.query.clrId, auditContext(req));
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName}"`, "Cache-Control": "no-store" });
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};
