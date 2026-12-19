import { body, query } from "express-validator";
import {
  emailRule,
  idempotencyKeyRule,
  isNewRecord,
  optionalText,
  paginationRules,
  passwordRule,
  requiredId,
  requiredText,
  saveId,
  statusRule,
} from "../../../common/utils/validation.utils.js";

const isCreate = (req) => isNewRecord(req.body.useId);

export const paginationUsersSchema = [
  ...paginationRules(),
  optionalText("name", "Nombre", 100),
  optionalText("email", "Correo", 150),
  body("proId").optional({ values: "falsy" }).isInt({ min: 1 }).toInt(),
];

export const getUserSchema = [requiredId(query, "useId", "El usuario")];

export const saveUserSchema = [
  saveId("useId"),
  requiredText("name", "El nombre", 100),
  requiredText("lastname", "El apellido", 100),
  emailRule("email"),
  requiredId(body, "proId", "El perfil"),
  // Obligatoria al crear; opcional al editar (si viene, el administrador la cambia).
  body("password").custom((value, { req }) => {
    if (isCreate(req) && !value) throw new Error("La contraseña es requerida.");
    return true;
  }),
  passwordRule("password", { optional: true }),
  idempotencyKeyRule(isCreate),
];

export const changeStatusUserSchema = [requiredId(body, "useId", "El usuario"), statusRule("staId")];

export const deleteUserSchema = [requiredId(body, "useId", "El usuario")];
