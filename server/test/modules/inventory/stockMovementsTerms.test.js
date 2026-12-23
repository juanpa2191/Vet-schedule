// Reglas puras del inventario (ADR-0016): signo por tipo, cantidades exactas, FEFO y alertas.
import {
  ALERTS,
  decimalText,
  fefoSort,
  isExpired,
  isExpiring,
  isOptionalMoney,
  isQuantity,
  matchesAlert,
  MOVEMENT_TYPES,
  productStatus,
  signedQuantity,
  stockProblem,
  sumQuantities,
} from "../../../src/modules/inventory/stockMovements/stockMovementsTerms.js";

const lot = (id, expiry, stock, extra = {}) => ({ plt_id: id, plt_number: id, plt_expiry_date: expiry ? new Date(`${expiry}T00:00:00Z`) : null, plt_is_default: !expiry, stock, ...extra });

describe("cantidades e importes como texto exacto (DEC-024)", () => {
  it("una cantidad es mayor que cero con hasta dos decimales; la coma decimal se acepta", () => {
    expect(["1", "2.5", "2,5", "0.01", "9999999999.99"].every(isQuantity)).toBe(true);
    expect(["0", "0.00", "-1", "1.234", "abc", "", null, "12345678901"].some(isQuantity)).toBe(false);
  });

  it("costo y precio son opcionales, no negativos y con dos decimales", () => {
    expect([undefined, null, "", "0", "18000", "9000.5"].every(isOptionalMoney)).toBe(true);
    expect(["-1", "1.234", "x"].some(isOptionalMoney)).toBe(false);
    expect(decimalText("9000.5")).toBe("9000.50");
    expect(decimalText("")).toBeNull();
  });

  it("el signo lo fija el tipo: entradas y reversos de vacuna suman; salidas, ajustes de salida y bajas restan", () => {
    expect(signedQuantity(MOVEMENT_TYPES.ENTRY, "3")).toBe("3.00");
    expect(signedQuantity(MOVEMENT_TYPES.VACCINATION_VOID, "1")).toBe("1.00");
    expect(signedQuantity(MOVEMENT_TYPES.ADJUST_IN, "0.5")).toBe("0.50");
    for (const type of ["ENTRY_VOID", "VACCINATION", "PATIENT_USE", "INTERNAL_USE", "DISPENSE", "ADJUST_OUT", "WRITE_OFF"]) {
      expect(signedQuantity(type, "1.5")).toBe("-1.50");
    }
  });

  it("la suma es exacta: 0.1 + 0.2 = 0.30", () => {
    expect(sumQuantities(["0.10", "0.20"]).toFixed(2)).toBe("0.30");
  });

  it("una salida que deja el lote negativo tiene un mensaje con lo disponible", () => {
    expect(stockProblem("2", "2", lot("A1", "2027-01-01", "2"))).toBeNull();
    expect(stockProblem("1.5", "2", lot("A1", "2027-01-01", "1.5"))).toBe("El lote A1 tiene 1.50 disponibles.");
    expect(stockProblem("0", "1", lot("x", null, "0"))).toBe("Solo hay 0.00 disponibles.");
  });
});

describe("vencimientos, FEFO y alertas (ADR-0016, decisiones 7 y 10)", () => {
  const today = "2026-12-23";

  it("vencido es antes de hoy; por vencer, dentro de los días de la clínica; el lote interno no vence", () => {
    expect(isExpired(lot("a", "2026-12-22", "1"), today)).toBe(true);
    expect(isExpired(lot("a", "2026-12-23", "1"), today)).toBe(false);
    expect(isExpired(lot("x", null, "1"), today)).toBe(false);
    expect(isExpiring(lot("a", "2027-02-21", "1"), today, 60)).toBe(true);
    expect(isExpiring(lot("a", "2027-02-22", "1"), today, 60)).toBe(false);
  });

  it("FEFO: el que vence primero arriba y el lote interno al final", () => {
    const sorted = fefoSort([lot("C", "2027-12-31", "1"), lot("int", null, "1"), lot("A", "2027-01-15", "1")]);
    expect(sorted.map((l) => l.plt_id)).toEqual(["A", "C", "int"]);
  });

  it("estado del producto: stock, stock sin vencer y las tres alertas", () => {
    const status = productStatus({
      lots: [lot("vencido", "2026-12-01", "2"), lot("pronto", "2027-01-10", "3"), lot("lejos", "2028-01-01", "1"), lot("vacio", "2027-01-05", "0")],
      minStock: "4",
      today,
      expiryDays: 60,
    });
    expect(status).toEqual({ stock: "6.00", usableStock: "4.00", nearestExpiry: "2027-01-10", expiringLots: 1, expiredLots: 1, low: true, expiring: true, expired: true });
    expect([ALERTS.LOW, ALERTS.EXPIRING, ALERTS.EXPIRED].every((alert) => matchesAlert(status, alert))).toBe(true);
    expect(productStatus({ lots: [lot("x", null, "10")], minStock: null, today, expiryDays: 60 })).toMatchObject({ low: false, expiring: false, expired: false, stock: "10.00" });
  });
});
