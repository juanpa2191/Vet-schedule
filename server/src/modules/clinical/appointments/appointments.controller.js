import * as service from "./appointments.service.js";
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

const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;

export const getAppointmentsController = handle(async (req, ctx) => ({ body: await service.getAppointments(req.query, ctx) }));

export const getAppointmentController = handle(async (req, ctx) => ({ body: await service.getAppointment(req.query.aptId, ctx) }));

export const getPetUpcomingAppointmentsController = handle(async (req, ctx) => ({ body: await service.getPetUpcomingAppointments(req.query.petId, ctx) }));

export const saveAppointmentController = handle(async (req, ctx) => {
  const { aptId, petId, vetId, type, start, end, reason, comments, outsideHours } = req.body;
  const body = await service.saveAppointment({ aptId: aptId || null, petId, vetId, type, start, end, reason, comments, outsideHours: outsideHours === true, ctx, idempotencyKey: key(req) });
  return { status: aptId ? 200 : 201, body };
});

export const confirmAppointmentController = handle(async (req, ctx) => ({ body: await service.confirmAppointment({ aptId: req.body.aptId, ctx, idempotencyKey: key(req) }) }));

export const markNoShowAppointmentController = handle(async (req, ctx) => ({ body: await service.markNoShowAppointment({ aptId: req.body.aptId, ctx, idempotencyKey: key(req) }) }));

export const cancelAppointmentController = handle(async (req, ctx) => ({
  body: await service.cancelAppointment({ aptId: req.body.aptId, reason: req.body.reason, ctx, idempotencyKey: key(req) }),
}));

export const attendAppointmentController = handle(async (req, ctx) => ({
  body: await service.attendAppointment({ aptId: req.body.aptId, vaccination: req.body.vaccination ?? null, deworming: req.body.deworming ?? null, ctx, idempotencyKey: key(req) }),
}));

// Sala de espera (ADR-0022).
export const checkInAppointmentController = handle(async (req, ctx) => ({
  body: await service.checkInAppointment({ aptId: req.body.aptId, urgent: req.body.urgent === true, ctx, idempotencyKey: key(req) }),
}));

export const undoCheckInAppointmentController = handle(async (req, ctx) => ({ body: await service.undoCheckInAppointment({ aptId: req.body.aptId, ctx, idempotencyKey: key(req) }) }));

export const setUrgentAppointmentController = handle(async (req, ctx) => ({
  body: await service.setUrgentAppointment({ aptId: req.body.aptId, urgent: req.body.urgent === true, ctx, idempotencyKey: key(req) }),
}));

export const walkInAppointmentController = handle(async (req, ctx) => {
  const { petId, vetId, type, reason } = req.body;
  return { status: 201, body: await service.walkInAppointment({ petId, vetId, type, reason, urgent: req.body.urgent === true, ctx, idempotencyKey: key(req) }) };
});

export const listWaitingRoomController = handle(async (req, ctx) => ({ body: await service.listWaitingRoom({ vetId: req.query.vetId || null }, ctx) }));
