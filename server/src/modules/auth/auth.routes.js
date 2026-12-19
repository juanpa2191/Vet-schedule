import express from "express";
import { verifyToken } from "../../common/middlewares/authjwt.middleware.js";
import { validate } from "../../common/middlewares/validate.middleware.js";
import { authRateLimit } from "../../common/middlewares/rateLimit.middleware.js";
import { loginSchema, updatePasswordSchema, updateThemeModeSchema } from "./auth.validation.js";
import {
  loginController,
  logoutController,
  refreshController,
  updatePasswordController,
  updateThemeModeController,
  verifyTokenController,
} from "./auth.controller.js";

const routes = express.Router();

// Públicas a propósito: no exponen datos de un usuario; la identidad sale de las cookies.
routes.post("/login", authRateLimit, loginSchema, validate, loginController);
routes.post("/refresh", authRateLimit, refreshController);
routes.post("/logout", logoutController);

// Autoservicio: el sujeto es siempre req.user.
routes.get("/verify_token", verifyToken, verifyTokenController);
routes.put("/update_theme_mode", verifyToken, updateThemeModeSchema, validate, updateThemeModeController);
routes.put("/update_password", verifyToken, authRateLimit, updatePasswordSchema, validate, updatePasswordController);

export default routes;
