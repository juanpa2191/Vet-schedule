import * as service from "./users.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// Solo viaja el id del usuario OBJETIVO; quien actúa sale de req.user (DEC-005).

export const paginationUsersController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.paginationUsers(req.body));
  } catch (err) {
    return next(err);
  }
};

export const getUserController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.getUser(req.query.useId));
  } catch (err) {
    return next(err);
  }
};

export const saveUserController = async (req, res, next) => {
  try {
    const { useId, name, lastname, email, proId, password } = req.body;
    const result = await service.saveUser({
      useId: useId || 0,
      name,
      lastname,
      email,
      proId,
      password: password || null,
      ctx: auditContext(req),
      idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null,
    });
    return res.status(useId ? 200 : 201).json(result);
  } catch (err) {
    return next(err);
  }
};

export const changeStatusUserController = async (req, res, next) => {
  try {
    const { useId, staId } = req.body;
    return res.status(200).json(await service.changeStatusUser({ useId, staId, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};

export const deleteUserController = async (req, res, next) => {
  try {
    return res.status(200).json(await service.deleteUser({ useId: req.body.useId, ctx: auditContext(req) }));
  } catch (err) {
    return next(err);
  }
};
