// Numeración, vigencia, arqueo y envío (ADR-0017, decisiones 7, 10 y 12): reglas puras.
import { isResolutionValidOn, missingFiscalData, nextInRange, rangesOverlap, resolutionWarnings } from "../../../src/modules/billing/billingSettings/billingSettingsTerms.js";
import { expectedCash, totalsByMethod } from "../../../src/modules/billing/cashSessions/cashSessionsTerms.js";
import { canDispatch, messagesText } from "../../../src/modules/billing/electronicDocuments/electronicDocumentsTerms.js";

describe("numeración (decisión 10)", () => {
  const resolution = { irs_from: 100, irs_to: 109, irs_valid_from: new Date("2026-01-01T00:00:00Z"), irs_valid_to: new Date("2026-12-31T00:00:00Z") };

  it("el siguiente número es el mayor usado + 1 o el inicio; null al agotarse", () => {
    expect(nextInRange(resolution, null)).toBe(100);
    expect(nextInRange(resolution, 104)).toBe(105);
    expect(nextInRange(resolution, 109)).toBeNull();
  });

  it("vigencia por fecha de la clínica; las internas no vencen", () => {
    expect(isResolutionValidOn(resolution, "2026-12-31")).toBe(true);
    expect(isResolutionValidOn(resolution, "2027-01-01")).toBe(false);
    expect(isResolutionValidOn({ irs_valid_from: null, irs_valid_to: null }, "2030-01-01")).toBe(true);
  });

  it("avisa con menos del 10 % del rango o menos de 30 días", () => {
    expect(resolutionWarnings({ ...resolution, irs_to: 199 }, 195, "2026-12-10")).toEqual(["Quedan 5 números del rango.", "La resolución vence en 21 días."]);
    expect(resolutionWarnings(resolution, null, "2026-06-01")).toEqual(["El rango de numeración se agotó."]);
  });

  it("dos rangos del mismo prefijo no se cruzan", () => {
    expect(rangesOverlap({ prefix: "FE", from: 1, to: 100 }, { prefix: "FE", from: 100, to: 200 })).toBe(true);
    expect(rangesOverlap({ prefix: "FE", from: 1, to: 100 }, { prefix: "FE", from: 101, to: 200 })).toBe(false);
    expect(rangesOverlap({ prefix: "FE", from: 1, to: 100 }, { prefix: "FV", from: 1, to: 100 })).toBe(false);
  });

  it("lista lo que falta para facturar electrónicamente", () => {
    expect(missingFiscalData({})).toHaveLength(7);
  });
});

describe("arqueo (decisión 7)", () => {
  it("esperado = base + efectivo − cambio + ingresos − egresos − reembolsos en efectivo", () => {
    expect(expectedCash({ opening: "100000", cashPayments: ["70000"], changes: ["8100"], ins: ["5000"], outs: ["2000"], cashRefunds: ["11900"] }).toFixed(2)).toBe("153000.00");
  });

  it("totales por medio con todos los medios", () => {
    const totals = totalsByMethod([{ method: "CASH", amount: "10" }, { method: "CASH", amount: "5.5" }, { method: "TRANSFER", amount: "3" }]);
    expect(totals.CASH.toFixed(2)).toBe("15.50");
    expect(totals.DEBIT_CARD.toFixed(2)).toBe("0.00");
  });
});

describe("envío al proveedor (decisión 12)", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  it("no reenvía lo aceptado ni lo rechazado salvo a mano, ni lo reclamado hace menos de un minuto", () => {
    expect(canDispatch({ edc_status: "ACCEPTED" }, { manual: true, now })).toBe(false);
    expect(canDispatch({ edc_status: "REJECTED" }, { manual: false, now })).toBe(false);
    expect(canDispatch({ edc_status: "REJECTED" }, { manual: true, now })).toBe(true);
    expect(canDispatch({ edc_status: "PENDING", edc_last_attempt_at: new Date("2026-12-23T11:59:30Z") }, { manual: false, now })).toBe(false);
    expect(canDispatch({ edc_status: "SEND_ERROR", edc_last_attempt_at: new Date("2026-12-23T11:58:00Z") }, { manual: false, now })).toBe(true);
  });

  it("los mensajes se guardan cortos", () => {
    expect(messagesText(["a", null, "b"])).toBe("a | b");
    expect(messagesText([])).toBeNull();
    expect(messagesText("x".repeat(3000))).toHaveLength(2000);
  });
});
