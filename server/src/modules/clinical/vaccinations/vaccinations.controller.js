import * as service from "./vaccinations.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { VACCINATION_FIELDS } from "./vaccinationsTerms.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const content = (body) => Object.fromEntries(VACCINATION_FIELDS.map(({ field }) => [field, body[field]]));
const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;

export const getVaccinationController = handle(async (req, ctx) => ({ body: await service.getVaccination(req.query.clrId, ctx) }));

export const saveVaccinationController = handle(async (req, ctx) => {
  const { clrId, petId, vetId, attendedAt } = req.body;
  const body = await service.saveVaccination({ clrId: clrId || null, petId, vetId, attendedAt, ...content(req.body), ctx, idempotencyKey: key(req) });
  return { status: clrId ? 200 : 201, body };
});

export const closeVaccinationController = handle(async (req, ctx) => ({ body: await service.closeVaccination({ clrId: req.body.clrId, ctx, idempotencyKey: key(req) }) }));

export const correctVaccinationController = handle(async (req, ctx) => ({
  body: await service.correctVaccination({ clrId: req.body.clrId, correctionReason: req.body.correctionReason, ...content(req.body), ctx, idempotencyKey: key(req) }),
}));

export const previewNextDoseController = handle(async (req, ctx) => ({
  body: await service.previewNextDose({ vaccineId: req.query.vaccineId, attendedAt: req.query.attendedAt }, ctx),
}));

export const getVaccinationLotsController = handle(async (req, ctx) => ({
  body: await service.getVaccinationLots({ vaccineId: req.query.vaccineId, attendedAt: req.query.attendedAt }, ctx),
}));

export const getPetVaccinationsController = handle(async (req, ctx) => ({ body: await service.getPetVaccinations(req.query.petId, ctx) }));

/** El carnet en PDF viaja como archivo para descargar; no se guarda ni pasa por caché. */
export const getVaccinationCardPdfController = async (req, res, next) => {
  try {
    const { buffer, fileName } = await service.getVaccinationCardPdf(req.query.petId, auditContext(req));
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" });
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};
