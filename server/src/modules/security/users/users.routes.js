import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  changeStatusUserSchema,
  deleteUserSchema,
  getUserSchema,
  getUserSignatureSchema,
  paginationUsersSchema,
  saveUserSchema,
  saveUserSignatureSchema,
} from "./users.validation.js";
import {
  changeStatusUserController,
  deleteUserController,
  getUserController,
  getUserSignatureController,
  paginationUsersController,
  saveUserController,
  saveUserSignatureController,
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
// Firma (ADR-0005, decisión 5): la gestiona quien puede editar usuarios.
routes.get("/get_user_signature", verifyToken, requirePermission(P.edit), getUserSignatureSchema, validate, getUserSignatureController);
routes.put("/save_user_signature", verifyToken, requirePermission(P.edit), saveUserSignatureSchema, validate, saveUserSignatureController);
routes.put("/delete_user", verifyToken, requirePermission(P.delete), deleteUserSchema, validate, deleteUserController);

export default routes;
