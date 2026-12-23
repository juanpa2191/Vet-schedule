// Ventas (ADR-0017): borrador, cobro con varios medios y recibo. Una venta pagada no se edita: se
// corrige con una nota crédito (creditNotes).
import express from "express";
import { verifyToken } from "../../../common/middlewares/authjwt.middleware.js";
import { requirePermission } from "../../../common/middlewares/requirePermission.middleware.js";
import { validate } from "../../../common/middlewares/validate.middleware.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { confirmSaleSchema, discardSaleSchema, getSaleSchema, paginationSalesSchema, pendingChargesSchema, saveSaleSchema } from "./sales.validation.js";
import {
  confirmSaleController,
  discardSaleController,
  getReceiptPdfController,
  getSaleController,
  paginationSalesController,
  pendingChargesController,
  saveSaleController,
} from "./sales.controller.js";

const P = PERMISSIONS.billing.sales;
const routes = express.Router();

routes.post("/pagination_sales", verifyToken, requirePermission(P.view), paginationSalesSchema, validate, paginationSalesController);
routes.get("/get_sale", verifyToken, requirePermission(P.view), getSaleSchema, validate, getSaleController);
routes.get("/get_receipt_pdf", verifyToken, requirePermission(P.view), getSaleSchema, validate, getReceiptPdfController);
routes.get("/pending_charges", verifyToken, requirePermission(P.create), pendingChargesSchema, validate, pendingChargesController);
routes.post("/save_sale", verifyToken, requirePermission(P.create), saveSaleSchema, validate, saveSaleController);
routes.put("/discard_sale", verifyToken, requirePermission(P.create), discardSaleSchema, validate, discardSaleController);
routes.put("/confirm_sale", verifyToken, requirePermission(P.confirm), confirmSaleSchema, validate, confirmSaleController);

export default routes;
