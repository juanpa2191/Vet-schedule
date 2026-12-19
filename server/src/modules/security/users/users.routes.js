import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { changeStatusUserSchema, deleteUserSchema, getUserSchema, paginationUsersSchema, saveUserSchema } from "./users.validation.js";
import {
  changeStatusUserController,
  deleteUserController,
  getUserController,
  paginationUsersController,
  saveUserController,
} from "./users.controller.js";

const P = PERMISSIONS.security.users;
const routes = express.Router();

routes.post("/pagination_users", verifyToken, requirePermission(P.view), paginationUsersSchema, validate, paginationUsersController);
routes.get("/get_user", verifyToken, requirePermission(P.view), getUserSchema, validate, getUserController);
routes.post(
  "/save_user",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.useId) ? P.create : P.edit)),
  saveUserSchema,
  validate,
  saveUserController
);
routes.put("/change_status_user", verifyToken, requirePermission(P.changeStatus), changeStatusUserSchema, validate, changeStatusUserController);
routes.put("/delete_user", verifyToken, requirePermission(P.delete), deleteUserSchema, validate, deleteUserController);

export default routes;
