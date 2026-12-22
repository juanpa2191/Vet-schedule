// Alcance de clínica central (ADR-0015, decisión 2): la extensión suma cli_id del contexto a toda
// operación sobre un modelo con cli_id, y falla cerrado sin contexto.
import {
  applyClinicScope,
  ClinicScopeError,
  clinicScopeExtension,
  currentClinicId,
  runInClinicScope,
  runWithoutClinicScope,
} from "../../../src/common/services/clinicScope.service.js";
import { testId } from "../../helpers/ids.js";

const A = testId(101);
const B = testId(102);
const scoped = (operation, args) => applyClinicScope({ model: "tbl_pets", operation, args }, { cliId: A });

describe("applyClinicScope", () => {
  it.each(["findMany", "findFirst", "count", "groupBy", "aggregate", "updateMany", "deleteMany"])("%s: suma cli_id en un AND sin pisar el where", (operation) => {
    const args = scoped(operation, { where: { sta_id: 1, AND: [{ pet_name: "Luna" }] } });
    expect(args.where).toEqual({ sta_id: 1, AND: [{ pet_name: "Luna" }, { cli_id: A }] });
  });

  it("where único (findUnique, update, delete): conserva la clave y suma la clínica", () => {
    expect(scoped("findUnique", { where: { pet_id: testId(1) } }).where).toEqual({ pet_id: testId(1), AND: [{ cli_id: A }] });
    expect(scoped("update", { where: { pet_id: testId(1) }, data: { pet_name: "x" } }).where).toEqual({ pet_id: testId(1), AND: [{ cli_id: A }] });
    expect(scoped("delete", { where: { pet_id: testId(1) } }).where).toEqual({ pet_id: testId(1), AND: [{ cli_id: A }] });
  });

  it("un AND en forma de objeto se conserva", () => {
    expect(scoped("findMany", { where: { AND: { sta_id: 1 } } }).where).toEqual({ AND: [{ sta_id: 1 }, { cli_id: A }] });
  });

  it("findMany sin where: filtra igual por la clínica", () => {
    expect(scoped("findMany", undefined).where).toEqual({ AND: [{ cli_id: A }] });
  });

  it("create: pone la clínica del contexto", () => {
    expect(scoped("create", { data: { pet_name: "Luna" } }).data).toEqual({ pet_name: "Luna", cli_id: A });
  });

  it("create con la misma clínica: se acepta", () => {
    expect(scoped("create", { data: { cli_id: A } }).data).toEqual({ cli_id: A });
  });

  it("create en otra clínica: lanza", () => {
    expect(() => scoped("create", { data: { cli_id: B } })).toThrow(ClinicScopeError);
  });

  it("createMany: cada fila recibe la clínica; una de otra clínica lanza", () => {
    expect(scoped("createMany", { data: [{ pet_name: "a" }, { pet_name: "b" }] }).data).toEqual([
      { pet_name: "a", cli_id: A },
      { pet_name: "b", cli_id: A },
    ]);
    expect(() => scoped("createMany", { data: [{ cli_id: B }] })).toThrow(ClinicScopeError);
  });

  it("update que cambia la clínica: lanza", () => {
    expect(() => scoped("update", { where: { pet_id: testId(1) }, data: { cli_id: B } })).toThrow(ClinicScopeError);
    expect(() => scoped("updateMany", { where: {}, data: { cli_id: B } })).toThrow(ClinicScopeError);
  });

  it("upsert: alcance en el where, clínica en el create, sin cambio de clínica en el update", () => {
    const args = scoped("upsert", { where: { pet_id: testId(1) }, create: { pet_name: "a" }, update: { pet_name: "b" } });
    expect(args).toEqual({ where: { pet_id: testId(1), AND: [{ cli_id: A }] }, create: { pet_name: "a", cli_id: A }, update: { pet_name: "b" } });
    expect(() => scoped("upsert", { where: { pet_id: testId(1) }, create: {}, update: { cli_id: B } })).toThrow(ClinicScopeError);
  });

  it("sin contexto: falla cerrado", () => {
    expect(() => applyClinicScope({ model: "tbl_pets", operation: "findMany", args: {} }, undefined)).toThrow(ClinicScopeError);
  });

  it("fuera del alcance (plataforma, arranque): no cambia nada", () => {
    const args = { where: { pet_id: testId(1) } };
    expect(applyClinicScope({ model: "tbl_pets", operation: "findUnique", args }, { unscoped: true })).toBe(args);
  });

  it("modelo sin cli_id (catálogos globales, hijos): no cambia nada y no exige contexto", () => {
    const args = { where: { spe_id: testId(1) } };
    expect(applyClinicScope({ model: "tbl_species", operation: "findMany", args }, undefined)).toBe(args);
  });

  it("la propia clínica también se filtra por la del contexto", () => {
    expect(applyClinicScope({ model: "tbl_clinics", operation: "findMany", args: {} }, { cliId: A }).where).toEqual({ AND: [{ cli_id: A }] });
  });
});

describe("contexto por petición", () => {
  it("runInClinicScope expone la clínica dentro y no fuera", async () => {
    expect(currentClinicId()).toBeNull();
    await runInClinicScope(A, async () => {
      await Promise.resolve();
      expect(currentClinicId()).toBe(A);
    });
    expect(currentClinicId()).toBeNull();
  });

  it("runInClinicScope sin clínica: lanza", () => {
    expect(() => runInClinicScope(null, () => {})).toThrow();
  });

  it("la extensión usa el contexto vigente", async () => {
    const calls = [];
    const query = (args) => {
      calls.push(args);
      return Promise.resolve([]);
    };
    const hook = clinicScopeExtension.query.$allModels.$allOperations;
    await runInClinicScope(A, () => hook({ model: "tbl_owners", operation: "findMany", args: {}, query }));
    await runWithoutClinicScope(() => hook({ model: "tbl_owners", operation: "findMany", args: {}, query }));
    expect(calls).toEqual([{ where: { AND: [{ cli_id: A }] } }, {}]);
    expect(() => hook({ model: "tbl_owners", operation: "findMany", args: {}, query })).toThrow(ClinicScopeError);
  });
});
