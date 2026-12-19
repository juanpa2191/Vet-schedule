import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { getMenuController } from "./general.controller.js";

const routes = express.Router();

// Autoservicio: el menú es el del propio req.user, filtrado por sus permisos efectivos.
routes.get("/get_menu", verifyToken, getMenuController);

export default routes;
