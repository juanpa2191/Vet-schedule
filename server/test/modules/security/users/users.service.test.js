import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/security/users/users.service.js");

const ctx = { useId: testId(1), ip: "::1", operationId: "op" };

describe("users.service: acciones sobre uno mismo (ADR-0003, decisión 11)", () => {
  it("nadie se elimina a sí mismo", async () => {
    await expect(service.deleteUser({ useId: testId(1), ctx })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("nadie se desactiva a sí mismo", async () => {
    await expect(service.changeStatusUser({ useId: testId(1), staId: 2, ctx })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("la propia contraseña no se cambia por la edición de usuarios", async () => {
    await expect(
      service.saveUser({ useId: testId(1), name: "A", lastname: "B", email: "a@b.com", proId: testId(1), password: "nueva1234", ctx })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("users.service: sesiones", () => {
  it("desactivar a otro usuario cierra todas sus sesiones", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ use_id: testId(5), sta_id: 1 });
    prismaMock.tbl_users.update.mockResolvedValue({});
    prismaMock.tbl_sessions.deleteMany.mockResolvedValue({ count: 1 });
    await service.changeStatusUser({ useId: testId(5), staId: 2, ctx });
    expect(prismaMock.tbl_sessions.deleteMany).toHaveBeenCalledWith({ where: { use_id: testId(5) } });
  });

  it("eliminar lo ya eliminado: 404", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ use_id: testId(5), sta_id: 3 });
    await expect(service.deleteUser({ useId: testId(5), ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("no asigna un perfil inactivo a un usuario nuevo", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue(null);
    prismaMock.tbl_profiles.findUnique.mockResolvedValue({ sta_id: 2 });
    await expect(
      service.saveUser({ useId: undefined, name: "A", lastname: "B", email: "n@b.com", proId: testId(4), password: "clave1234", ctx, idempotencyKey: null })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
