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

describe("users.service: alcance de clínica (ADR-0005)", () => {
  const scoped = { ...ctx, cliId: testId(900) };

  it("listar y consultar filtran por la clínica de la sesión", async () => {
    prismaMock.tbl_users.findMany.mockResolvedValue([]);
    prismaMock.tbl_users.count.mockResolvedValue(0);
    prismaMock.tbl_users.groupBy.mockResolvedValue([]);
    await service.paginationUsers({}, scoped);
    expect(JSON.stringify(prismaMock.tbl_users.findMany.mock.calls.at(-1)[0].where)).toContain(`"cli_id":"${testId(900)}"`);
    prismaMock.tbl_users.findFirst.mockResolvedValue(null);
    await expect(service.getUser(testId(5), scoped)).rejects.toMatchObject({ statusCode: 404 });
    expect(prismaMock.tbl_users.findFirst.mock.calls.at(-1)[0].where).toMatchObject({ use_id: testId(5), cli_id: testId(900) });
  });

  it("un usuario de otra clínica responde 404, como si no existiera", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ use_id: testId(5), sta_id: 1, cli_id: testId(901) });
    await expect(service.deleteUser({ useId: testId(5), ctx: scoped })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("users.service: firma (ADR-0005, decisión 5)", () => {
  const scoped = { ...ctx, cliId: testId(900) };
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]).toString("base64");

  it("guarda la primera firma con id nuevo y audita sin la imagen", async () => {
    prismaMock.tbl_audit_log.createMany.mockClear();
    prismaMock.tbl_users.findUnique.mockResolvedValue({ sta_id: 1, cli_id: testId(900) });
    prismaMock.tbl_user_signatures.findUnique.mockResolvedValue(null);
    prismaMock.tbl_user_signatures.create.mockResolvedValue({});
    await expect(service.saveUserSignature({ useId: testId(5), image: PNG, ctx: scoped })).resolves.toEqual({ message: "Firma guardada." });
    const data = prismaMock.tbl_user_signatures.create.mock.calls.at(-1)[0].data;
    expect(data).toMatchObject({ use_id: testId(5), usg_mime: "image/png", usg_size: 9, usg_create_by: testId(1) });
    expect(data.usg_id).toMatch(/^[0-9a-f-]{36}$/);
    const row = prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data[0];
    expect(row).toMatchObject({ aud_field: "firma", aud_new_value: "imagen de 9 bytes" });
  });

  it("reemplaza la firma existente", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ sta_id: 1, cli_id: testId(900) });
    prismaMock.tbl_user_signatures.findUnique.mockResolvedValue({ usg_size: 100 });
    prismaMock.tbl_user_signatures.update.mockResolvedValue({});
    await expect(service.saveUserSignature({ useId: testId(5), image: PNG, ctx: scoped })).resolves.toEqual({ message: "Firma reemplazada." });
  });

  it("una imagen que no es PNG ni JPEG responde 400 sin abrir la transacción", async () => {
    prismaMock.$transaction.mockClear();
    await expect(service.saveUserSignature({ useId: testId(5), image: Buffer.from("GIF89a").toString("base64"), ctx: scoped })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
