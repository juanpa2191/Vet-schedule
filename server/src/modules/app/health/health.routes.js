import express from "express";
import { healthController } from "./health.controller.js";

const routes = express.Router();

// Pública a propósito (DEC-030): no recibe parámetros, no expone datos ni ejecuta acciones. Atiende HEAD.
routes.get("/", healthController);

export default routes;
