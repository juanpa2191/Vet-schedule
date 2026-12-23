import * as service from "./creditNotes.service.js";
import { auditContext } from "../../../common/services/audit.service.js";
import { IDEMPOTENCY_HEADER } from "../../../common/services/idempotency.service.js";

// La clínica y quien actúa salen de la sesión (auditContext); nunca del body (ADR-0005, DEC-005).
export const createCreditNoteController = async (req, res, next) => {
  try {
    const money = (value) => (value === undefined || value === null || value === "" ? null : String(value).trim().replace(",", "."));
    const { salId, concept, reason, refundMethod, lines } = req.body;
    const body = await service.createCreditNote({
      salId,
      concept,
      reason: reason.trim(),
      refundMethod,
      lines: lines.map((line) => ({ slnId: line.slnId, quantity: money(line.quantity), amount: money(line.amount), restock: Boolean(line.restock) })),
      ctx: auditContext(req),
      idempotencyKey: req.get(IDEMPOTENCY_HEADER) || null,
    });
    return res.status(201).json(body);
  } catch (err) {
    return next(err);
  }
};
