import * as service from "./profiles.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// El controller solo lee req, arma el contexto desde req.user y delega errores con next(err).
// El autor nunca sale del body (DEC-005): auditContext lo toma de la sesión.

export const paginationProfilesController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.paginationProfiles(req.body));
  } catch (err) {
    return next(err);
  }
};

export const getProfileController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getProfile(req.query.proId));
  } catch (err) {
    return next(err);
  }
};

export const getProfilesSelectController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getProfilesSelect({ includeId: req.query.includeId }));
  } catch (err) {
    return next(err);
  }
};

export const saveProfileController = async (req, res, next) => {
  try {
    const { proId, name, description } = req.body;
    const result = await service.saveProfile({
      proId: proId || 0,
      name,
      description,
      ctx: auditContext(req),
      idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null,
    });
    return res.status(proId ? 200 : 201).json(result);
  } catch (err) {
    return next(err);
  }
};

export const changeStatusProfileController = async (req, res, next) => {
  try {
    const { proId, staId } = req.body;
    return res.status(200).json(await service.changeStatusProfile({ proId, staId, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};

export const deleteProfileController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.deleteProfile({ proId: req.body.proId, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};
