import * as service from "./stockMovements.service.js";
import * as importService from "./inventoryImport.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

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

export const paginationMovementsController = handle(async (req, ctx) => ({ body: await service.paginationMovements(req.body, ctx) }));

export const paginationEntriesController = handle(async (req, ctx) => ({ body: await service.paginationEntries(req.body, ctx) }));

export const getEntryController = handle(async (req, ctx) => ({ body: await service.getEntry(req.query.senId, ctx) }));

export const createEntryController = handle(async (req, ctx) => {
  const { date, supplier, supplierTaxId, invoiceNumber, notes, lines } = req.body;
  const body = await service.createEntry({
    entry: { date, supplier: text(supplier), supplierTaxId: text(supplierTaxId) || null, invoiceNumber: text(invoiceNumber) || null, notes: text(notes) || null },
    lines: lines.map((line) => ({
      prdId: line.prdId,
      lotNumber: text(line.lotNumber) || null,
      expiryDate: line.expiryDate || null,
      quantity: String(line.quantity).trim().replace(",", "."),
      unitCost: line.unitCost === undefined || line.unitCost === null || line.unitCost === "" ? null : String(line.unitCost).trim().replace(",", "."),
    })),
    ctx,
    idempotencyKey: key(req),
  });
  return { status: 201, body };
});

export const voidEntryController = handle(async (req, ctx) => ({
  body: await service.voidEntry({ senId: req.body.senId, reason: text(req.body.reason), ctx, idempotencyKey: key(req) }),
}));

const movementInput = (req, ctx) => ({
  prdId: req.body.prdId,
  pltId: req.body.pltId,
  type: req.body.type,
  quantity: String(req.body.quantity).trim().replace(",", "."),
  reason: text(req.body.reason) || null,
  ctx,
  idempotencyKey: key(req),
});

export const createExitController = handle(async (req, ctx) => ({
  status: 201,
  body: await service.createExit({ ...movementInput(req, ctx), clrId: req.body.clrId || null }),
}));

export const createAdjustmentController = handle(async (req, ctx) => ({ status: 201, body: await service.createAdjustment(movementInput(req, ctx)) }));

// Carga del inventario inicial desde Excel (fase 11, bloque C).
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const importTemplateController = async (req, res, next) => {
  try {
    const buffer = await importService.buildImportTemplate(auditContext(req));
    res.set({ "Content-Type": XLSX_TYPE, "Content-Disposition": 'attachment; filename="plantilla-inventario.xlsx"', "Cache-Control": "no-store" });
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
};

export const previewImportController = handle(async (req, ctx) => ({ body: await importService.previewImport({ file: req.body.file }, ctx) }));

export const confirmImportController = handle(async (req, ctx) => ({
  status: 201,
  body: await importService.confirmImport({ file: req.body.file, fileName: text(req.body.fileName), ctx, idempotencyKey: key(req) }),
}));
