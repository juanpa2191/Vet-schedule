// Reglas puras de la venta y la nota crédito (ADR-0017, decisiones 3, 5 y 13).
import { checkPayments, creditLine, lineAmounts, missingBuyerData, saleTotals } from "../../../src/modules/billing/sales/salesTerms.js";

const text = (amounts) => Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, v?.toFixed ? v.toFixed(2) : v]));

describe("salesTerms (ADR-0017)", () => {
  it("una línea con IVA incluido: bruto − descuento, y base e IVA si la clínica es responsable", () => {
    expect(text(lineAmounts({ quantity: "2", unitPrice: "11900", discount: "0", vat: "IVA_19", vatResponsible: true }))).toEqual({
      rate: "19.00",
      base: "20000.00",
      vat: "3800.00",
      total: "23800.00",
      discount: "0.00",
    });
    expect(text(lineAmounts({ quantity: "1", unitPrice: "11900", discount: "1900", vat: "IVA_19", vatResponsible: false }))).toMatchObject({ base: "10000.00", vat: "0.00", total: "10000.00" });
  });

  it("el descuento no puede superar el valor de la línea", () => {
    expect(lineAmounts({ quantity: "1", unitPrice: "100", discount: "101", vat: "EXEMPT", vatResponsible: true })).toEqual({ error: "El descuento no puede superar el valor de la línea." });
  });

  it("los totales suman las líneas ya redondeadas", () => {
    const lines = [lineAmounts({ quantity: "1", unitPrice: "999.99", vat: "IVA_19", vatResponsible: true }), lineAmounts({ quantity: "3", unitPrice: "0.33", vat: "IVA_5", vatResponsible: true })];
    const totals = saleTotals(lines);
    expect(totals.total.toFixed(2)).toBe("1000.98");
    expect(totals.subtotal.plus(totals.vatTotal).toFixed(2)).toBe("1000.98");
  });

  it("los pagos cubren el total, lo que no es efectivo no lo supera y el cambio sale del efectivo", () => {
    expect(checkPayments([], "10")).toEqual({ error: "Registra al menos un pago." });
    expect(checkPayments([{ method: "CASH", amount: "5" }], "10").error).toMatch(/no cubren/);
    expect(checkPayments([{ method: "DEBIT_CARD", amount: "15" }], "10").error).toMatch(/no puede superar el total/);
    expect(checkPayments([{ method: "CASH", amount: "50000" }, { method: "TRANSFER", amount: "20000" }], "61900").change.toFixed(2)).toBe("8100.00");
  });

  it("la nota crédito devuelve unidades en proporción y nunca más de lo cobrado", () => {
    const line = { total: "100", quantity: "3", vatRate: "19" };
    const part = creditLine({ concept: "RETURN", line, previous: { amount: 0, quantity: 0 }, request: { quantity: "1" }, description: "Collar" });
    expect(part.total.toFixed(2)).toBe("33.33");
    expect(part.base.plus(part.vat).toFixed(2)).toBe("33.33");
    const rest = creditLine({ concept: "RETURN", line, previous: { amount: "33.33", quantity: "1" }, request: {}, description: "Collar" });
    expect([rest.quantity.toFixed(2), rest.total.toFixed(2)]).toEqual(["2.00", "66.67"]);
    expect(creditLine({ concept: "RETURN", line, previous: { amount: "100", quantity: "3" }, request: {}, description: "Collar" }).error).toMatch(/ya se acreditó/);
    expect(creditLine({ concept: "RETURN", line, previous: { amount: 0, quantity: 0 }, request: { quantity: "4" }, description: "Collar" }).error).toMatch(/solo quedan/);
  });

  it("un descuento o ajuste acredita un valor sin unidades y no supera lo que queda", () => {
    const line = { total: "100", quantity: "1", vatRate: "0" };
    expect(creditLine({ concept: "DISCOUNT", line, previous: { amount: 0, quantity: 0 }, request: { amount: "30" }, description: "Consulta" })).toMatchObject({ quantity: null });
    expect(creditLine({ concept: "PRICE_ADJUSTMENT", line, previous: { amount: "80", quantity: 0 }, request: { amount: "30" }, description: "Consulta" }).error).toMatch(/supera/);
    expect(creditLine({ concept: "DISCOUNT", line, previous: { amount: 0, quantity: 0 }, request: {}, description: "Consulta" }).error).toMatch(/escribe el valor/);
  });

  it("para facturarle al propietario pide documento distinto de «Otro», correo, tipo de persona y municipio", () => {
    expect(missingBuyerData(null)).toEqual(["el propietario"]);
    expect(missingBuyerData({ own_document_type: "OTHER", own_email: null, own_person_type: null, mun_id: null })).toHaveLength(4);
    expect(missingBuyerData({ own_document_type: "CC", own_email: "a@b.co", own_person_type: "NATURAL", mun_id: "x" })).toEqual([]);
  });
});
