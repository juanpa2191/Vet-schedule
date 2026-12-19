import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  changeStatusOwnerSchema,
  deleteOwnerSchema,
  getOwnerSchema,
  getOwnersSelectSchema,
  paginationOwnersSchema,
  revokeConsentSchema,
  saveConsentSchema,
  saveOwnerSchema,
} from "./owners.validation.js";
import {
  changeStatusOwnerController,
  deleteOwnerController,
  getOwnerController,
  getOwnersSelectController,
  paginationOwnersController,
  revokeConsentController,
  saveConsentController,
  saveOwnerController,
} from "./owners.controller.js";

const P = PERMISSIONS.clinical.owners;
const routes = express.Router();

routes.post("/pagination_owners", verifyToken, requirePermission(P.view), paginationOwnersSchema, validate, paginationOwnersController);
routes.get("/get_owner", verifyToken, requirePermission(P.view), getOwnerSchema, validate, getOwnerController);
// Selector para el formulario de mascota: datos personales, así que pide ver propietarios (no solo sesión).
routes.get("/get_owners_select", verifyToken, requirePermission(P.view), getOwnersSelectSchema, validate, getOwnersSelectController);
routes.post(
  "/save_owner",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.ownId) ? P.create : P.edit)),
  saveOwnerSchema,
  validate,
  saveOwnerController
);
routes.post("/save_consent", verifyToken, requirePermission(P.consent), saveConsentSchema, validate, saveConsentController);
routes.put("/revoke_consent", verifyToken, requirePermission(P.consent), revokeConsentSchema, validate, revokeConsentController);
routes.put("/change_status_owner", verifyToken, requirePermission(P.changeStatus), changeStatusOwnerSchema, validate, changeStatusOwnerController);
routes.put("/delete_owner", verifyToken, requirePermission(P.delete), deleteOwnerSchema, validate, deleteOwnerController);

export default routes;
