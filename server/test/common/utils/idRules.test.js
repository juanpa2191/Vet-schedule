import { validationResult } from "express-validator";
import { body, query } from "express-validator";
import { isNewRecord, optionalIdRule, requiredId, saveId } from "../../../src/common/utils/validation.utils.js";
import { idFilter } from "../../../src/common/utils/pagination.utils.js";
import { testId } from "../../helpers/ids.js";

const run = async (rule, req) => {
  await rule.run(req);
  return validationResult(req).array();
};

describe("ids UUID en validación y filtros (ADR-0014)", () => {
  it("isNewRecord: crear solo cuando el id no viene", () => {
    expect([undefined, null, ""].every(isNewRecord)).toBe(true);
    expect(isNewRecord(testId(1))).toBe(false);
  });

  it("requiredId acepta un UUID (y lo pasa a minúsculas) y rechaza un entero", async () => {
    const ok = { query: { proId: testId(7).toUpperCase() } };
    expect(await run(requiredId(query, "proId", "El perfil"), ok)).toEqual([]);
    expect(ok.query.proId).toBe(testId(7));
    expect(await run(requiredId(query, "proId", "El perfil"), { query: { proId: "5" } })).toHaveLength(1);
  });

  it("saveId deja crear sin id y rechaza un id mal formado", async () => {
    expect(await run(saveId("proId"), { body: { proId: null } })).toEqual([]);
    expect(await run(saveId("proId"), { body: { proId: testId(2) } })).toEqual([]);
    expect(await run(saveId("proId"), { body: { proId: 0 } })).toHaveLength(1);
  });

  it("optionalIdRule ignora el vacío y valida lo que viene", async () => {
    expect(await run(optionalIdRule(body, "proId"), { body: {} })).toEqual([]);
    expect(await run(optionalIdRule(body, "proId"), { body: { proId: "abc" } })).toHaveLength(1);
  });

  it("idFilter: UUID para tablas de datos, entero para catálogos fijos", () => {
    expect(idFilter("pro_id", testId(3))).toEqual({ pro_id: testId(3) });
    expect(idFilter("per_id", "10")).toEqual({ per_id: 10 });
    expect(idFilter("pro_id", "01a2-mal")).toBeNull();
    expect(idFilter("pro_id", "")).toBeNull();
  });
});
