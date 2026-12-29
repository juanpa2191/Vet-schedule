import { amountFilter, amountRanges } from "../../../src/common/utils/pagination.utils.js";

/** ¿El importe cae en alguno de los rangos? Se compara en centavos. */
const matches = (text, amount) => {
  const cents = (value) => BigInt(value.replace(".", ""));
  return amountRanges(text).some(({ gte, lt }) => cents(amount) >= cents(gte) && cents(amount) < cents(lt));
};

describe("pagination.utils: filtro de importes (DEC-051)", () => {
  it.each([
    ["18", "18.00", true],
    ["18", "18600.00", true],
    ["18", "1800000.50", true],
    ["18", "118.00", false],
    ["18", "19000.00", false],
    ["18.600", "18600.00", true],
    ["18.600", "186000.00", true],
    ["$ 18.6", "18600.00", true],
    ["18600,", "18600.99", true],
    ["18600,", "186000.00", false],
    ["18600,5", "18600.55", true],
    ["18600,5", "18600.60", false],
    ["18600,05", "18600.05", true],
    ["0", "0.00", true],
    ["0", "5.00", false],
  ])("%s encuentra %s: %s", (text, amount, expected) => {
    expect(matches(text, amount)).toBe(expected);
  });

  it("sin dígitos no filtra", () => {
    for (const text of [undefined, null, "", "  ", ".", ","]) expect(amountFilter("inv_total", text)).toBeNull();
  });

  it("el filtro une los rangos en un OR sobre la columna", () => {
    expect(amountFilter("inv_total", "18600,5")).toEqual({ OR: [{ inv_total: { gte: "18600.50", lt: "18600.60" } }] });
  });
});
