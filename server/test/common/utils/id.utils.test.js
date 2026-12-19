import { isId, newId } from "../../../src/common/utils/id.utils.js";

describe("id.utils (ADR-0014)", () => {
  it("genera UUID versión 7 con la variante RFC 9562", () => {
    const id = newId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(isId(id)).toBe(true);
  });

  it("los ids salen en orden de creación como texto, también en el mismo milisegundo", () => {
    const ids = Array.from({ length: 5000 }, () => newId());
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
  });

  it("lleva el milisegundo de creación en los primeros 48 bits", () => {
    const before = Date.now();
    const ms = Number.parseInt(newId().replaceAll("-", "").slice(0, 12), 16);
    expect(ms).toBeGreaterThanOrEqual(before);
    expect(ms).toBeLessThan(before + 1000);
  });

  it("isId rechaza lo que no es un UUID", () => {
    for (const value of [null, undefined, 1, "1", "", "abc", "00000000-0000-0000-0000-000000000000", newId().toUpperCase()]) {
      expect(isId(value)).toBe(false);
    }
  });
});
