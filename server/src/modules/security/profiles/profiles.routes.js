import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  changeStatusProfileSchema,
  deleteProfileSchema,
  getProfileSchema,
  getProfilesSelectSchema,
  paginationProfilesSchema,
  saveProfileSchema,
} from "./profiles.validation.js";
import {
  changeStatusProfileController,
  deleteProfileController,
  getProfileController,
  getProfilesSelectController,
  paginationProfilesController,
  saveProfileController,
} from "./profiles.controller.js";

const P = PERMISSIONS.security.profiles;
const routes = express.Router();

routes.post("/pagination_profiles", verifyToken, requirePermission(P.view), paginationProfilesSchema, validate, paginationProfilesController);
routes.get("/get_profile", verifyToken, requirePermission(P.view), getProfileSchema, validate, getProfileController);
// Selector (DEC-018): solo sesión. Un catálogo de nombres no es sensible; cada formulario que lo usa tiene su permiso.
routes.get("/get_profiles_select", verifyToken, getProfilesSelectSchema, validate, getProfilesSelectController);
routes.post(
  "/save_profile",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.proId) ? P.create : P.edit)),
  saveProfileSchema,
  validate,
  saveProfileController
);
routes.put("/change_status_profile", verifyToken, requirePermission(P.changeStatus), changeStatusProfileSchema, validate, changeStatusProfileController);
routes.put("/delete_profile", verifyToken, requirePermission(P.delete), deleteProfileSchema, validate, deleteProfileController);

export default routes;
