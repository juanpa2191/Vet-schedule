import * as service from "./clinics.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// El controller solo lee req y delega. El autor sale de la sesión (DEC-005).

const CLINIC_FIELDS = ["name", "taxId", "address", "city", "phone", "email", "timezone"];
const pick = (source, keys) => Object.fromEntries(keys.map((key) => [key, source[key]]));

export const paginationClinicsController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.paginationClinics(req.body));
  } catch (err) {
    return next(err);
  }
};

export const getClinicController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getClinic(req.query.cliId));
  } catch (err) {
    return next(err);
  }
};

export const createClinicController = async (req, res, next) => {
  try {
    const { adminName, adminLastname, adminEmail } = req.body;
    const result = await service.createClinic({
      ...pick(req.body, CLINIC_FIELDS),
      adminName,
      adminLastname,
      adminEmail,
      ctx: auditContext(req),
      idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null,
    });
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
};

export const updateClinicController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.updateClinic({ cliId: req.body.cliId, ...pick(req.body, CLINIC_FIELDS), ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};

export const changeStatusClinicController = async (req, res, next) => {
  try {
    const { cliId, staId } = req.body;
    return res.status(200).json(await service.changeStatusClinic({ cliId, staId, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};
