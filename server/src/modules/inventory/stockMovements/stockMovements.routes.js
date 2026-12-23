// Entradas, salidas, ajustes e historial del inventario (ADR-0016). Los movimientos no se editan ni se
// borran: un error se corrige con un movimiento contrario o anulando la entrada.
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import {
  createAdjustmentSchema,
  createEntrySchema,
  createExitSchema,
  getEntrySchema,
  paginationEntriesSchema,
  paginationMovementsSchema,
  voidEntrySchema,
} from "./stockMovements.validation.js";
import {
  createAdjustmentController,
  createEntryController,
  createExitController,
  getEntryController,
  paginationEntriesController,
  paginationMovementsController,
  voidEntryController,
} from "./stockMovements.controller.js";

const P = PERMISSIONS.inventory;
const routes = express.Router();

routes.post("/pagination_movements", verifyToken, requirePermission(P.movements.view), paginationMovementsSchema, validate, paginationMovementsController);
routes.post("/pagination_entries", verifyToken, requirePermission(P.movements.view), paginationEntriesSchema, validate, paginationEntriesController);
routes.get("/get_entry", verifyToken, requirePermission(P.movements.view), getEntrySchema, validate, getEntryController);
routes.post("/create_entry", verifyToken, requirePermission(P.entries.create), createEntrySchema, validate, createEntryController);
routes.put("/void_entry", verifyToken, requirePermission(P.entries.void), voidEntrySchema, validate, voidEntryController);
routes.post("/create_exit", verifyToken, requirePermission(P.exits.create), createExitSchema, validate, createExitController);
routes.post("/create_adjustment", verifyToken, requirePermission(P.adjustments.create), createAdjustmentSchema, validate, createAdjustmentController);

export default routes;
