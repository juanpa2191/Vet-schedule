import { validationResult } from "express-validator";
import { createMasterSchemas } from "../../../src/common/utils/masterValidation.utils.js";
import { VACCINES_MASTER } from "../../../src/modules/admin/vaccines/vaccines.service.js";
import { BREEDS_MASTER } from "../../../src/modules/admin/breeds/breeds.service.js";
import { testId } from "../../helpers/ids.js";

const KEY = "11111111-1111-4111-8111-111111111111";
const runSave = async (master, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, headers, get: (name) => headers[name.toLowerCase()] };
  for (const rule of createMasterSchemas(master).save) await rule.run(req);
  return { errors: validationResult(req).array().map((e) => e.msg), body: req.body };
};

describe("createMasterSchemas (DEC-020)", () => {
  it("un entero opcional acepta vacío pero valida el 0 contra el rango", async () => {
    expect((await runSave(VACCINES_MASTER, { name: "Lepto", boosterDays: null })).errors).toEqual([]);
    expect((await runSave(VACCINES_MASTER, { name: "Lepto", boosterDays: 0 })).errors).toEqual([
      "El valor de los días de refuerzo debe ser un número entero entre 1 y 1095.",
    ]);
    expect((await runSave(VACCINES_MASTER, { name: "Lepto", boosterDays: "180" })).body.boosterDays).toBe(180);
  });

  it("una referencia obligatoria exige un UUID, con mensaje sin género", async () => {
    expect((await runSave(BREEDS_MASTER, { name: "Criollo" })).errors).toEqual(["Falta la especie."]);
    expect((await runSave(BREEDS_MASTER, { name: "Criollo", speId: "7" })).errors).toEqual(["Falta la especie."]);
    expect((await runSave(BREEDS_MASTER, { name: "Criollo", speId: testId(1).toUpperCase() })).body.speId).toBe(testId(1));
  });

  it("crear exige la clave de idempotencia; editar no", async () => {
    expect((await runSave(BREEDS_MASTER, { name: "Criollo", speId: testId(1) }, {})).errors).toHaveLength(1);
    expect((await runSave(BREEDS_MASTER, { breId: testId(2), name: "Criollo", speId: testId(1) }, {})).errors).toEqual([]);
  });
});
