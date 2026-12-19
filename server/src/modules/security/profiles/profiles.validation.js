import { body, query } from "express-validator";
import {
  idempotencyKeyRule,
  isNewRecord,
  optionalText,
  paginationRules,
  requiredId,
  requiredText,
  saveId,
  statusRule,
} from "../../../common/utils/validation.utils.js";

export const paginationProfilesSchema = [
  ...paginationRules(),
  optionalText("name", "Nombre", 100),
  optionalText("description", "Descripción", 255),
  body("proId").optional({ values: "falsy" }).isInt({ min: 1 }).toInt(),
];

export const getProfileSchema = [requiredId(query, "proId", "El perfil")];

export const getProfilesSelectSchema = [query("includeId").optional({ values: "falsy" }).isInt({ min: 1 }).toInt()];

export const saveProfileSchema = [
  saveId("proId"),
  requiredText("name", "El nombre", 100),
  optionalText("description", "La descripción", 255),
  idempotencyKeyRule((req) => isNewRecord(req.body.proId)),
];

export const changeStatusProfileSchema = [requiredId(body, "proId", "El perfil"), statusRule("staId")];

export const deleteProfileSchema = [requiredId(body, "proId", "El perfil")];
