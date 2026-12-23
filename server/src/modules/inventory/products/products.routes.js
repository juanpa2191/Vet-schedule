// Productos del inventario (ADR-0016). Sin eliminar: un producto se inactiva.
import express from "express";
import { isNewRecord } from "../../../common/utils/validation.utils.js";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { changeProductStatusSchema, getProductSchema, getProductsSelectSchema, paginationProductsSchema, saveProductSchema } from "./products.validation.js";
import {
  changeProductStatusController,
  getInventoryAlertsController,
  getProductController,
  getProductsSelectController,
  paginationProductsController,
  saveProductController,
} from "./products.controller.js";

const P = PERMISSIONS.inventory.products;
const routes = express.Router();

routes.post("/pagination_products", verifyToken, requirePermission(P.view), paginationProductsSchema, validate, paginationProductsController);
routes.get("/get_product", verifyToken, requirePermission(P.view), getProductSchema, validate, getProductController);
routes.get("/get_products_select", verifyToken, requirePermission(P.view), getProductsSelectSchema, validate, getProductsSelectController);
routes.get("/get_inventory_alerts", verifyToken, requirePermission(P.view), getInventoryAlertsController);
routes.post(
  "/save_product",
  verifyToken,
  requirePermission((req) => (isNewRecord(req.body.prdId) ? P.create : P.edit)),
  saveProductSchema,
  validate,
  saveProductController
);
routes.put("/change_product_status", verifyToken, requirePermission(P.changeStatus), changeProductStatusSchema, validate, changeProductStatusController);

export default routes;
