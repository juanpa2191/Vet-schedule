import * as service from "./clinicSettings.service.js";
import { auditContext } from "../../../common/services/audit.service.js";

// La clínica sale de la sesión (ADR-0005): ningún endpoint recibe cliId.

export const getClinicSettingsController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getClinicSettings(auditContext(req)));
  } catch (err) {
    return next(err);
  }
};

export const saveClinicSettingsController = async (req, res, next) => {
  try {
    const { name, taxId, address, city, phone, email, timezone, inventoryExpiryDays, dewormInternalDays, dewormExternalDays } = req.body;
    return res.status(200).json(await service.saveClinicSettings({ name, taxId, address, city, phone, email, timezone, inventoryExpiryDays, dewormInternalDays, dewormExternalDays, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};
