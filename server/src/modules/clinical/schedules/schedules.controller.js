import * as service from "./schedules.service.js";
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

/** Con editVet se cambia a cualquier veterinario; con editOwn, solo a sí mismo (lo decide el service). */
const canEditAnyVet = (req) => hasEffectivePermission(req.user, PERMISSIONS.clinical.schedules.editVet);

export const getClinicHoursController = handle(async (_req, ctx) => ({ body: await service.getClinicHours(ctx) }));

export const saveClinicHoursController = handle(async (req, ctx) => ({ body: await service.saveClinicHours({ hours: req.body.hours, ctx }) }));

export const listClosuresController = handle(async (req, ctx) => ({ body: await service.listClosures({ from: req.query.from || null }, ctx) }));

export const createClosureController = handle(async (req, ctx) => {
  const { date, open, close, reason } = req.body;
  return { status: 201, body: await service.createClosure({ date, open, close, reason, ctx, idempotencyKey: key(req) }) };
});

export const deleteClosureController = handle(async (req, ctx) => ({ body: await service.deleteClosure({ cclId: req.body.cclId, ctx }) }));

export const getVetScheduleController = handle(async (req, ctx) => ({ body: await service.getVetSchedule({ vetId: req.query.vetId }, ctx) }));

export const saveVetHoursController = handle(async (req, ctx) => ({
  body: await service.saveVetHours({ vetId: req.body.vetId, hours: req.body.hours, ctx, canEditAnyVet: await canEditAnyVet(req) }),
}));

export const createAbsenceController = handle(async (req, ctx) => {
  const { vetId, start, end, reason } = req.body;
  return { status: 201, body: await service.createAbsence({ vetId, start, end, reason, ctx, idempotencyKey: key(req), canEditAnyVet: await canEditAnyVet(req) }) };
});

export const deleteAbsenceController = handle(async (req, ctx) => ({
  body: await service.deleteAbsence({ vabId: req.body.vabId, ctx, canEditAnyVet: await canEditAnyVet(req) }),
}));

export const listFreeSlotsController = handle(async (req, ctx) => {
  const { vetId, date, minutes } = req.query;
  return { body: await service.listFreeSlots({ vetId, date, minutes }, ctx) };
});

export const listOutOfScheduleController = handle(async (_req, ctx) => ({ body: await service.listOutOfSchedule(ctx) }));

export const getHolidaysController = handle(async (req, ctx) => ({ body: await service.getHolidays({ year: req.query.year }, ctx) }));
