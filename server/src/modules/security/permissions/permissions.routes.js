import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  getProfilePermissionsSchema,
  getUserPermissionsSchema,
  saveProfilePermissionsSchema,
  saveUserPermissionsSchema,
} from "./permissions.validation.js";
import {
  getCatalogController,
  getProfilePermissionsController,
  getUserPermissionsController,
  saveProfilePermissionsController,
  saveUserPermissionsController,
} from "./permissions.controller.js";

const { users, profiles } = PERMISSIONS.security;
const routes = express.Router();

// Solo sesión: el catálogo son ids sin datos; el cliente lo necesita para decidir qué mostrar (ADR-0003, decisión 7).
routes.get("/get_catalog", verifyToken, getCatalogController);

routes.get("/get_profile_permissions", verifyToken, requirePermission(profiles.assign), getProfilePermissionsSchema, validate, getProfilePermissionsController);
routes.put("/save_profile_permissions", verifyToken, requirePermission(profiles.assign), saveProfilePermissionsSchema, validate, saveProfilePermissionsController);
routes.get("/get_user_permissions", verifyToken, requirePermission(users.assign), getUserPermissionsSchema, validate, getUserPermissionsController);
routes.put("/save_user_permissions", verifyToken, requirePermission(users.assign), saveUserPermissionsSchema, validate, saveUserPermissionsController);

export default routes;
