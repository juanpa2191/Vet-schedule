import * as service from "./permissions.service.js";
import { auditContext } from "../../../common/services/audit.service.js";

export const getCatalogController = (_req, res) => res.status(200).json(service.getCatalog());

export const getProfilePermissionsController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getProfilePermissions(req.query.proId));
  } catch (err) {
    return next(err);
  }
};

export const saveProfilePermissionsController = async (req, res, next) => {
  try {
    const { proId, perIds } = req.body;
    return res.status(200).json(await service.saveProfilePermissions({ proId, perIds, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};

export const getUserPermissionsController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getUserPermissions(req.query.useId, auditContext(req)));
  } catch (err) {
    return next(err);
  }
};

export const saveUserPermissionsController = async (req, res, next) => {
  try {
    const { useId, perIds } = req.body;
    return res.status(200).json(await service.saveUserPermissions({ useId, perIds, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};
