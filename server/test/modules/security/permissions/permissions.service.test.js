import { jest } from "@jest/globals";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { desiredToExceptions, saveProfilePermissions } = await import("../../../../src/modules/security/permissions/permissions.service.js");
const { PLATFORM_CLINIC_ID } = await import("../../../../src/common/constants/platform.constants.js");

describe("desiredToExceptions (DEC-026)", () => {
  it("concede lo deseado que el perfil no da, niega lo que el perfil da y no se desea, y nada redundante", () => {
    const exceptions = desiredToExceptions(new Set([1, 2, 3]), [1, 3, 9]);
    expect(exceptions).toEqual(
      expect.arrayContaining([
        { per_id: 9, usp_granted: 1 },
        { per_id: 2, usp_granted: 0 },
      ])
    );
    expect(exceptions).toHaveLength(2);
  });
});

describe("permisos de la plataforma (ADR-0015)", () => {
  const proId = "00000000-0000-7000-8000-000000000002";

  beforeEach(() => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue({ sta_id: 1 });
    prismaMock.tbl_permissions.count.mockImplementation(({ where }) => Promise.resolve(where.per_id.in.length));
    prismaMock.tbl_permissions.findMany.mockResolvedValue([]);
    prismaMock.tbl_profile_permissions.findMany.mockResolvedValue([]);
  });

  it("una clínica no puede asignarse permisos de la plataforma: 400", async () => {
    const ctx = { useId: proId, cliId: "00000000-0000-7000-8000-0000000000c1", operationId: "op" };
    await expect(saveProfilePermissions({ proId, perIds: [1, 901], ctx })).rejects.toMatchObject({ statusCode: 400 });
    await expect(saveProfilePermissions({ proId, perIds: [1, 111], ctx })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("la plataforma sí los asigna", async () => {
    const ctx = { useId: proId, cliId: PLATFORM_CLINIC_ID, operationId: "op" };
    await expect(saveProfilePermissions({ proId, perIds: [1, 901], ctx })).resolves.toEqual({ message: "Permisos del perfil actualizados." });
  });
});
