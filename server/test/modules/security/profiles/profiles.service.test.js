import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/security/profiles/profiles.service.js");
const { payloadHash } = await import("../../../../src/common/services/idempotency.service.js");

const ctx = { useId: testId(1), cliId: testId(50), ip: "::1", operationId: "op" };
const KEY = "0b6c3f6e-1b7a-4c1e-9f1e-2a3b4c5d6e7f";
const profile = (extra = {}) => ({ pro_id: testId(2), pro_name: "Operador", pro_description: null, sta_id: 1, ...extra });

describe("profiles.service (CRUD_STANDARD, paso 6)", () => {
  it("crea con la clave de idempotencia y el autor de la sesión", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(null);
    prismaMock.tbl_profiles.findFirst.mockResolvedValue(null);
    prismaMock.tbl_profiles.create.mockResolvedValue({ pro_id: testId(5) });
    const result = await service.saveProfile({ proId: undefined, name: "Nuevo", ctx, idempotencyKey: KEY });
    expect(result).toEqual({ message: "Perfil creado.", proId: testId(5) });
    expect(prismaMock.tbl_profiles.create.mock.calls[0][0].data).toMatchObject({
      pro_name: "Nuevo",
      pro_create_by: testId(1),
      pro_update_by: testId(1),
      pro_idempotency_key: KEY,
      sta_id: 1,
      cli_id: testId(50),
    });
  });

  it("el reintento con la misma clave devuelve lo creado sin crear otro", async () => {
    prismaMock.tbl_profiles.create.mockClear();
    prismaMock.tbl_profiles.findUnique.mockResolvedValue({ pro_id: testId(5), pro_create_by: testId(1), pro_idempotency_hash: payloadHash({ name: "Nuevo", description: null }) });
    await expect(service.saveProfile({ proId: undefined, name: "Nuevo", ctx, idempotencyKey: KEY })).resolves.toEqual({ message: "Perfil creado.", proId: testId(5) });
    expect(prismaMock.tbl_profiles.create).not.toHaveBeenCalled();
  });

  it("nombre duplicado entre no eliminados: 409", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(null);
    prismaMock.tbl_profiles.findFirst.mockResolvedValue({ pro_id: testId(9) });
    await expect(service.saveProfile({ proId: undefined, name: "Operador", ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("edita bloqueando el perfil primero y audita solo lo que cambió", async () => {
    prismaMock.$queryRawUnsafe.mockClear();
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(profile());
    prismaMock.tbl_profiles.findFirst.mockResolvedValue(null);
    prismaMock.tbl_profiles.update.mockResolvedValue({});
    prismaMock.tbl_audit_log.createMany.mockClear();
    await service.saveProfile({ proId: testId(2), name: "Operador", description: "Nueva", ctx });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FOR UPDATE/);
    const rows = prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data;
    expect(rows.map((r) => r.aud_field)).toEqual(["pro_description"]);
  });

  it("eliminar llena las columnas de eliminación (DEC-006)", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(profile());
    prismaMock.tbl_users.count.mockResolvedValue(0);
    prismaMock.tbl_profiles.update.mockClear();
    await service.deleteProfile({ proId: testId(2), ctx });
    expect(prismaMock.tbl_profiles.update.mock.calls[0][0].data).toMatchObject({ sta_id: 3, pro_delete_by: testId(1), pro_delete_at: expect.any(Date) });
  });

  it("eliminar lo ya eliminado: 404", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(profile({ sta_id: 3 }));
    await expect(service.deleteProfile({ proId: testId(2), ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("eliminar un perfil en uso: 409 con el motivo", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(profile());
    prismaMock.tbl_users.count.mockResolvedValue(2);
    await expect(service.deleteProfile({ proId: testId(2), ctx })).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining("2 usuarios") });
  });

  it.each(["ADMIN", "PLATFORM"])("el perfil Administrador (%s) no se elimina ni se desactiva (ADR-0015)", async (baseKey) => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(profile({ pro_base_key: baseKey }));
    prismaMock.tbl_users.count.mockResolvedValue(0);
    await expect(service.deleteProfile({ proId: testId(2), ctx })).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.changeStatusProfile({ proId: testId(2), staId: 2, ctx })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("los perfiles base Veterinario y Auxiliar sí se pueden eliminar sin usuarios", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(profile({ pro_base_key: "VET" }));
    prismaMock.tbl_users.count.mockResolvedValue(0);
    await expect(service.deleteProfile({ proId: testId(2), ctx })).resolves.toEqual({ message: "Perfil eliminado." });
  });
});
