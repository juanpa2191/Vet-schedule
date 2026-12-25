import * as service from "./reminders.service.js";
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

const SETTING_FIELDS = Object.freeze(["enabled", "emailEnabled", "whatsappEnabled", "preferredChannel", "appointmentHours", "vaccineDays", "windowStart", "windowEnd", "provider"]);

export const getSettingsController = handle(async (_req, ctx) => ({ body: await service.getReminderSettings(ctx) }));

export const saveSettingsController = handle(async (req, ctx) => {
  const settings = Object.fromEntries(SETTING_FIELDS.map((field) => [field, req.body[field]]));
  // Sin la clave "credentials" se conservan las guardadas; con null se borran.
  const credentials = Object.hasOwn(req.body, "credentials") ? req.body.credentials : undefined;
  return { body: await service.saveReminderSettings({ settings, credentials, ctx }) };
});

export const sendTestController = handle(async (req, ctx) => ({ body: await service.sendTestReminder({ channel: req.body.channel }, ctx) }));

export const runNowController = handle(async (_req, ctx) => ({ body: await service.runRemindersNow(ctx) }));

export const paginationRemindersController = handle(async (req, ctx) => ({ body: await service.paginationReminders(req.body, ctx) }));

export const listSourceController = handle(async (req, ctx) => ({ body: await service.listSourceReminders({ aptId: req.query.aptId || null, petId: req.query.petId || null }, ctx) }));

export const recentFailedController = handle(async (_req, ctx) => ({ body: await service.getRecentFailedReminders(ctx) }));

export const resendController = handle(async (req, ctx) => ({ status: 201, body: await service.resendReminder({ remId: req.body.remId, ctx }) }));

export const skipController = handle(async (req, ctx) => ({ body: await service.skipReminder({ remId: req.body.remId, ctx }) }));
