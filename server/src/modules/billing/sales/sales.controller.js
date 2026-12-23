import * as service from "./sales.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";
import { hasEffectivePermission } from "../../../common/services/effectivePermissions.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
const handle = (work) => async (req, res, next) => {
  try {
    const { status = 200, body } = await work(req, auditContext(req));
    return res.status(status).json(body);
  } catch (err) {
    return next(err);
  }
};

const key = (req) => req.get(IDEMPOTENCY_HEADER) || null;
const text = (value) => (typeof value === "string" ? value.trim() : value);
const money = (value) => (value === undefined || value === null || value === "" ? null : String(value).trim().replace(",", "."));
const canDiscount = (req) => hasEffectivePermission(req.user, PERMISSIONS.billing.sales.discount);

export const paginationSalesController = handle(async (req, ctx) => ({ body: await service.paginationSales(req.body, ctx) }));

export const getSaleController = handle(async (req, ctx) => ({ body: await service.getSale(req.query.salId, ctx) }));

export const pendingChargesController = handle(async (req, ctx) => ({ body: await service.pendingCharges({ ownId: req.query.ownId || null, petId: req.query.petId || null }, ctx) }));

export const saveSaleController = handle(async (req, ctx) => {
  const { salId, buyerType, ownId, petId, notes, lines } = req.body;
  const body = await service.saveSale({
    sale: { salId: salId || null, buyerType, ownId: ownId || null, petId: petId || null, notes: text(notes) || null },
    lines: lines.map((line) => ({
      kind: line.kind,
      svcId: line.svcId || null,
      prdId: line.prdId || null,
      pltId: line.pltId || null,
      clrId: line.clrId || null,
      quantity: money(line.quantity),
      unitPrice: money(line.unitPrice),
      discount: money(line.discount),
    })),
    canDiscount: await canDiscount(req),
    ctx,
    idempotencyKey: key(req),
  });
  return { status: salId ? 200 : 201, body };
});

export const discardSaleController = handle(async (req, ctx) => ({ body: await service.discardSale({ salId: req.body.salId, reason: text(req.body.reason), ctx }) }));

export const confirmSaleController = handle(async (req, ctx) => ({
  body: await service.confirmSale({
    salId: req.body.salId,
    payments: req.body.payments.map((p) => ({ method: p.method, amount: money(p.amount), reference: text(p.reference) || null })),
    ctx,
    idempotencyKey: key(req),
  }),
}));

export const getReceiptPdfController = async (req, res, next) => {
  try {
    const { buffer, fileName } = await service.getReceiptPdf(req.query.salId, auditContext(req));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};
