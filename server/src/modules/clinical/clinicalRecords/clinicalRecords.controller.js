import * as service from "./clinicalRecords.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    return res.status(200).json(await work(req, auditContext(req)));
  } catch (err) {
    return next(err);
  }
};

export const paginationClinicalRecordsController = handle((req, ctx) => service.paginationClinicalRecords(req.body, ctx));

export const getClinicalRecordController = handle((req, ctx) => service.getClinicalRecord(req.query.clrId, ctx));

export const getVetsSelectController = handle((_req, ctx) => service.getVetsSelect(ctx));
export const getMyOpenClinicalRecordsController = handle((_req, ctx) => service.getMyOpenClinicalRecords(ctx));

export const voidClinicalRecordController = handle((req, ctx) =>
  service.voidClinicalRecord({ clrId: req.body.clrId, reason: req.body.reason, ctx, idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null })
);
