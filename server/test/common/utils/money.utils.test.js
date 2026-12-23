// Aritmética monetaria (DEC-024): un solo redondeo (2 decimales, mitad hacia arriba), siempre Decimal.
import {
  isMoneyText,
  isOptionalMoneyText,
  moneyGt,
  moneyText,
  multiplyMoney,
  optionalMoneyText,
  percentOf,
  proportionalMoney,
  roundMoney,
  splitGross,
  sumMoney,
  vatRateOf,
} from "../../../src/common/utils/money.utils.js";

describe("money.utils (DEC-024)", () => {
  it("valida importes en texto: no negativos, hasta dos decimales, con coma o punto", () => {
    expect(["0", "12", "12.5", "12,50", "1234567890123456.99"].every(isMoneyText)).toBe(true);
    expect(["-1", "1.234", "abc", "", " ", "1e3"].some(isMoneyText)).toBe(false);
    expect([undefined, null, ""].every(isOptionalMoneyText)).toBe(true);
  });

  it("redondea a dos decimales con mitad hacia arriba, sin errores de punto flotante", () => {
    expect(moneyText("0.125")).toBe("0.13");
    expect(moneyText("2.675")).toBe("2.68");
    expect(sumMoney(["0.1", "0.2"]).toFixed(2)).toBe("0.30");
    expect(roundMoney("10.005").toFixed(2)).toBe("10.01");
    expect(optionalMoneyText("")).toBeNull();
  });

  it("multiplica cantidad por precio y calcula porcentajes y proporciones redondeando el resultado", () => {
    expect(multiplyMoney("2.5", "3333.33").toFixed(2)).toBe("8333.33");
    expect(percentOf("10000", "19").toFixed(2)).toBe("1900.00");
    expect(proportionalMoney("100", "1", "3").toFixed(2)).toBe("33.33");
    expect(proportionalMoney("100", "1", "0").toFixed(2)).toBe("0.00");
  });

  it("separa base e IVA de un precio con IVA incluido; el IVA es la diferencia exacta", () => {
    expect(splitGross("11900", "19")).toMatchObject({});
    const { base, vat, total } = splitGross("11900", "19");
    expect([base.toFixed(2), vat.toFixed(2), total.toFixed(2)]).toEqual(["10000.00", "1900.00", "11900.00"]);
    const odd = splitGross("999.99", "5");
    expect(odd.base.plus(odd.vat).toFixed(2)).toBe("999.99");
    expect(splitGross("5000", "0").vat.toFixed(2)).toBe("0.00");
  });

  it("la tarifa es 0 si la clínica no es responsable de IVA, y rechaza un tratamiento desconocido", () => {
    expect(vatRateOf("IVA_19", true).toFixed(0)).toBe("19");
    expect(vatRateOf("IVA_5", true).toFixed(0)).toBe("5");
    expect(vatRateOf("EXEMPT", true).toFixed(0)).toBe("0");
    expect(vatRateOf("IVA_19", false).toFixed(0)).toBe("0");
    expect(() => vatRateOf("IVA_99", true)).toThrow(/desconocido/);
    expect(moneyGt("10.01", "10")).toBe(true);
  });
});
