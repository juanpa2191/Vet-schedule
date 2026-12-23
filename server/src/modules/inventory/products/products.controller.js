import * as service from "./products.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { PRODUCT_FIELDS } from "./productsTerms.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const content = (body) => Object.fromEntries(PRODUCT_FIELDS.map(({ field }) => [field, body[field]]));

export const paginationProductsController = handle(async (req, ctx) => ({ body: await service.paginationProducts(req.body, ctx) }));

export const getProductController = handle(async (req, ctx) => ({ body: await service.getProduct(req.query.prdId, ctx) }));

export const getProductsSelectController = handle(async (req, ctx) => ({
  body: await service.getProductsSelect({ search: req.query.search, type: req.query.type, includeId: req.query.includeId }, ctx),
}));

export const getInventoryAlertsController = handle(async (_req, ctx) => ({ body: await service.getInventoryAlerts(ctx) }));

export const saveProductController = handle(async (req, ctx) => {
  const { prdId, tracksLots } = req.body;
  const body = await service.saveProduct({ prdId: prdId || null, tracksLots, ...content(req.body), ctx, idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null });
  return { status: prdId ? 200 : 201, body };
});

export const changeProductStatusController = handle(async (req, ctx) => ({
  body: await service.changeProductStatus({ prdId: req.body.prdId, staId: req.body.staId, ctx }),
}));
