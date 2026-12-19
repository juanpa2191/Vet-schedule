// Rutas y controllers de un catálogo (DEC-020), todas con verifyToken → requirePermission → esquema → validate.
// El selector (DEC-018) solo pide sesión: un catálogo de nombres no es sensible y lo usan formularios
// que tienen su propio permiso.
import express from "express";
import { verifyToken } from "../middlewares/authjwt.middleware.js";
import { requirePermission } from "../middlewares/requirePermission.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { auditContext } from "../services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../services/idempotency.service.js";
import { createMasterSchemas } from "./masterValidation.utils.js";
import { isNewRecord } from "./validation.utils.js";

const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req);
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

export const createMasterControllers = (service) => {
  const { config } = service;
  const id = config.idField;
  return {
    pagination: handle(async (req) => ({ body: await service.pagination(req.body, auditContext(req)) })),
    get: handle(async (req) => ({ body: await service.get(req.query[id], auditContext(req)) })),
    select: handle(async (req) => ({ body: await service.select(req.query, auditContext(req)) })),
    save: handle(async (req) => {
      const input = Object.fromEntries(config.fields.map((field) => [field.field, req.body[field.field]]));
      const creating = isNewRecord(req.body[id]);
      const body = await service.save({ id: creating ? null : req.body[id], ...input }, auditContext(req), req.get(IDEMPOTENCY_HEADER) || null);
      return { status: creating ? 201 : 200, body };
    }),
    changeStatus: handle(async (req) => ({ body: await service.changeStatus({ id: req.body[id], staId: req.body.staId }, auditContext(req)) })),
    remove: handle(async (req) => ({ body: await service.remove({ id: req.body[id] }, auditContext(req)) })),
  };
};

export const createMasterRouter = (service) => {
  const { config } = service;
  const P = config.permissions;
  const schemas = createMasterSchemas(config);
  const controllers = createMasterControllers(service);
  const routes = express.Router();
  routes.post(`/pagination_${config.plural}`, verifyToken, requirePermission(P.view), schemas.pagination, validate, controllers.pagination);
  routes.get(`/get_${config.entity}`, verifyToken, requirePermission(P.view), schemas.get, validate, controllers.get);
  routes.get(`/get_${config.plural}_select`, verifyToken, schemas.select, validate, controllers.select);
  routes.post(
    `/save_${config.entity}`,
    verifyToken,
    requirePermission((req) => (isNewRecord(req.body[config.idField]) ? P.create : P.edit)),
    schemas.save,
    validate,
    controllers.save
  );
  routes.put(`/change_status_${config.entity}`, verifyToken, requirePermission(P.changeStatus), schemas.changeStatus, validate, controllers.changeStatus);
  routes.put(`/delete_${config.entity}`, verifyToken, requirePermission(P.delete), schemas.remove, validate, controllers.remove);
  return routes;
};
