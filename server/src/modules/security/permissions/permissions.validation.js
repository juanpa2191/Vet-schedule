import { body, query } from "express-validator";
import { idArrayRule, requiredId } from "../../../common/utils/validation.utils.js";

export const getProfilePermissionsSchema = [requiredId(query, "proId", "El perfil")];
export const saveProfilePermissionsSchema = [requiredId(body, "proId", "El perfil"), ...idArrayRule("perIds", "Los permisos")];

export const getUserPermissionsSchema = [requiredId(query, "useId", "El usuario")];
export const saveUserPermissionsSchema = [requiredId(body, "useId", "El usuario"), ...idArrayRule("perIds", "Los permisos")];
