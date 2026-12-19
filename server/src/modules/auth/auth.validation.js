import { body } from "express-validator";
import { emailRule, passwordRule } from "../../common/utils/validation.utils.js";

export const loginSchema = [
  emailRule("email"),
  body("password").isString().withMessage("La contraseña es requerida.").notEmpty().withMessage("La contraseña es requerida.").isLength({ max: 72 }),
];

export const updateThemeModeSchema = [body("themeMode").isIn(["light", "dark"]).withMessage("Tema inválido.")];

export const updatePasswordSchema = [
  body("currentPassword").isString().notEmpty().withMessage("La contraseña actual es requerida.").isLength({ max: 72 }),
  passwordRule("newPassword"),
];
