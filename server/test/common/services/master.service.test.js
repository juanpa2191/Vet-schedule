import { jest } from "@jest/globals";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { defineMaster, createMasterService, masterMessages } = await import("../../../src/common/services/master.service.js");

const CLINIC = testId(900);
const ctx = { useId: testId(1), cliId: CLINIC, ip: "::1", operationId: "op" };
const KEY = "11111111-1111-4111-8111-111111111111";

const config = defineMaster({
  model: "tbl_vaccines",
  idColumn: "vcn_id",
  idField: "vcnId",
  prefix: "vcn",
  lockEntity: "VACUNA",
  entity: "vaccine",
  plural: "vaccines",
  label: "vacuna",
  labelPlural: "vacunas",
  feminine: true,
  permissions: { view: 1, create: 2, edit: 3, delete: 4, changeStatus: 5 },
  clinicScoped: true,
  fields: [
    { field: "name", column: "vcn_name", label: "El nombre", required: true, maxLength: 80, unique: true, filter: true, sortable: true },
    {
      field: "speId",
      column: "spe_id",
      label: "La especie",
      type: "reference",
      filter: true,
      reference: { model: "tbl_species", idColumn: "spe_id", lockEntity: "ESPECIE", relation: "tbl_species", labelColumn: "spe_name", label: "La especie" },
    },
    { field: "boosterDays", column: "vcn_booster_days", label: "Los días", type: "int", min: 1, max: 1095 },
  ],
  selectLabel: "vcn_name",
  selectFilters: ["speId"],
  dependents: [{ model: "tbl_breeds", column: "spe_id", label: "razas" }],
});
const service = createMasterService(config);
const row = (extra = {}) => ({ vcn_id: testId(10), cli_id: CLINIC, vcn_name: "Rabia", spe_id: null, vcn_booster_days: 365, sta_id: 1, ...extra });
const lockedTables = () => prismaMock.$queryRawUnsafe.mock.calls.map((c) => c[0].match(/FROM (\w+)/)[1]);

beforeEach(() => jest.clearAllMocks());

describe("defineMaster (DEC-020)", () => {
  it("rechaza una config incompleta o con un tipo desconocido", () => {
    expect(() => defineMaster({ model: "tbl_x" })).toThrow(/faltan/);
    expect(() => defineMaster({ ...config, fields: [{ field: "a", column: "x_a", type: "fecha" }] })).toThrow(/tipo inválido/);
    expect(() => defineMaster({ ...config, uniqueScope: ["x_otro"] })).toThrow(/uniqueScope/);
  });

  it("arma los mensajes con el género del catálogo", () => {
    expect(masterMessages(config)).toMatchObject({ created: "Vacuna creada.", duplicate: "Ya existe una vacuna con ese nombre.", notFound: "No se encontró la vacuna." });
    expect(masterMessages({ ...config, label: "tipo", feminine: false }).created).toBe("Tipo creado.");
  });
});

describe("createMasterService (DEC-020, ADR-0004, ADR-0005)", () => {
  it("crea con id nuevo, la clínica de la sesión, activo y la clave de idempotencia", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValue(null);
    prismaMock.tbl_vaccines.findFirst.mockResolvedValue(null);
    prismaMock.tbl_species.findUnique.mockResolvedValue({ sta_id: 1 });
    prismaMock.tbl_vaccines.create.mockResolvedValue({});
    const result = await service.save({ id: null, name: "Rabia", speId: testId(20), boosterDays: 365 }, ctx, KEY);
    const data = prismaMock.tbl_vaccines.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ cli_id: CLINIC, vcn_name: "Rabia", spe_id: testId(20), vcn_booster_days: 365, sta_id: 1, vcn_idempotency_key: KEY, vcn_create_by: ctx.useId });
    expect(result).toEqual({ message: "Vacuna creada.", vcnId: data.vcn_id });
    expect(lockedTables()).toEqual(["tbl_species"]);
  });

  it("un nombre repetido en la clínica responde 409", async () => {
    prismaMock.tbl_vaccines.findFirst.mockResolvedValue({ vcn_id: testId(11) });
    await expect(service.save({ id: null, name: "Rabia" }, ctx, null)).rejects.toMatchObject({ statusCode: 409, message: "Ya existe una vacuna con ese nombre." });
    expect(prismaMock.tbl_vaccines.findFirst.mock.calls[0][0].where).toMatchObject({ cli_id: CLINIC, vcn_name: "Rabia" });
  });

  it("no asigna una especie inactiva a un registro nuevo", async () => {
    prismaMock.tbl_species.findUnique.mockResolvedValue({ sta_id: 2 });
    await expect(service.save({ id: null, name: "X", speId: testId(20) }, ctx, null)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("edita bloqueando el catálogo referenciado y el registro, en el orden de LOCK_ORDER", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValue(row({ spe_id: testId(20) }));
    prismaMock.tbl_vaccines.findFirst.mockResolvedValue(null);
    prismaMock.tbl_species.findUnique.mockResolvedValue({ sta_id: 2 });
    prismaMock.tbl_vaccines.update.mockResolvedValue({});
    // La especie inactiva se acepta porque es la que el registro ya tenía (DEC-019).
    await expect(service.save({ id: testId(10), name: "Rabia canina", speId: testId(20), boosterDays: 365 }, ctx)).resolves.toEqual({ message: "Vacuna actualizada." });
    expect(lockedTables()).toEqual(["tbl_species", "tbl_vaccines"]);
  });

  it("un registro de otra clínica responde 404 en todas las escrituras", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValue(row({ cli_id: testId(901) }));
    await expect(service.save({ id: testId(10), name: "Rabia" }, ctx)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.changeStatus({ id: testId(10), staId: 2 }, ctx)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.remove({ id: testId(10) }, ctx)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("cambiar al mismo estado no escribe", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValue(row());
    await expect(service.changeStatus({ id: testId(10), staId: 1 }, ctx)).resolves.toEqual({ message: "La vacuna ya tenía ese estado." });
    expect(prismaMock.tbl_vaccines.update).not.toHaveBeenCalled();
  });

  it("eliminar algo en uso responde 409 con cuántos y de qué; si no, llena las columnas de eliminación", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValue(row());
    prismaMock.tbl_breeds.count.mockResolvedValueOnce(3);
    await expect(service.remove({ id: testId(10) }, ctx)).rejects.toMatchObject({ statusCode: 409, message: "No se puede eliminar la vacuna: tiene 3 razas." });
    prismaMock.tbl_breeds.count.mockResolvedValueOnce(0);
    prismaMock.tbl_vaccines.update.mockResolvedValue({});
    await expect(service.remove({ id: testId(10) }, ctx)).resolves.toEqual({ message: "Vacuna eliminada." });
    expect(prismaMock.tbl_vaccines.update.mock.calls[0][0].data).toMatchObject({ sta_id: 3, vcn_delete_by: ctx.useId, vcn_delete_at: expect.any(Date) });
  });

  it("el selector trae activos de la clínica, acotados por especie, más includeId", async () => {
    prismaMock.tbl_vaccines.findMany.mockResolvedValue([row()]);
    const options = await service.select({ speId: testId(20), includeId: testId(12) }, ctx);
    const where = prismaMock.tbl_vaccines.findMany.mock.calls[0][0].where;
    expect(where.cli_id).toBe(CLINIC);
    expect(where.AND).toEqual([{ spe_id: testId(20) }, { OR: [{ sta_id: 1 }, { vcn_id: testId(12), sta_id: { not: 3 } }] }]);
    expect(options[0]).toMatchObject({ value: testId(10), label: "Rabia", boosterDays: 365 });
  });

  it("con emptyMatchesAll, un registro sin valor sale con cualquier filtro", async () => {
    const withAll = createMasterService(defineMaster({ ...config, fields: config.fields.map((f) => (f.field === "speId" ? { ...f, emptyMatchesAll: true } : f)) }));
    prismaMock.tbl_vaccines.findMany.mockResolvedValue([]);
    await withAll.select({ speId: testId(20) }, ctx);
    expect(prismaMock.tbl_vaccines.findMany.mock.calls[0][0].where.AND[0]).toEqual({ OR: [{ spe_id: testId(20) }, { spe_id: null }] });
  });

  it("el listado filtra por la clínica y por los campos declarados, y devuelve el nombre de la referencia", async () => {
    prismaMock.tbl_vaccines.findMany.mockResolvedValue([{ ...row(), tbl_species: { spe_name: "Perro" }, updated_by_user: null }]);
    prismaMock.tbl_vaccines.count.mockResolvedValue(1);
    prismaMock.tbl_vaccines.groupBy.mockResolvedValue([{ sta_id: 1, _count: { _all: 1 } }]);
    const result = await service.pagination({ name: "rab", speId: testId(20), sortField: "inventado" }, ctx);
    const where = JSON.stringify(prismaMock.tbl_vaccines.findMany.mock.calls[0][0].where);
    expect(where).toContain(CLINIC);
    expect(where).toContain('"vcn_name":{"contains":"rab"}');
    expect(result.results[0]).toMatchObject({ vcnId: testId(10), name: "Rabia", speIdName: "Perro", statusName: "Activo" });
    expect(result.statusCounts).toEqual({ 1: 1 });
  });
});
