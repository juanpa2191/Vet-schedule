import { body, query } from "express-validator";
import {
  emailRule,
  idempotencyKeyRule,
  isNewRecord,
  optionalIdRule,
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
  optionalIdRule(body, "proId", "El perfil"),
];

export const getUserSchema = [requiredId(query, "useId", "El usuario")];

export const saveUserSchema = [
  saveId("useId"),
  requiredText("name", "El nombre", 100),
  requiredText("lastname", "El apellido", 100),
  emailRule("email"),
  requiredId(body, "proId", "El perfil"),
  optionalText("professionalCard", "La tarjeta profesional", 30),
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

export const getUserSignatureSchema = [requiredId(query, "useId", "El usuario")];

// La imagen viaja en base64 (hasta 200 KB de imagen ≈ 275.000 caracteres); el contenido lo valida el service.
export const saveUserSignatureSchema = [
  requiredId(body, "useId", "El usuario"),
  body("image").isString().withMessage("La firma es requerida.").isLength({ min: 1, max: 300_000 }).withMessage("La firma admite hasta 200 KB."),
];
