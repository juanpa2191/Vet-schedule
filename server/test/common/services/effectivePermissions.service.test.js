import { jest } from "@jest/globals";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { combineEffective, hasEffectivePermission } = await import("../../../src/common/services/effectivePermissions.service.js");

describe("permiso efectivo = (perfil ∪ concedidos) − negados (DEC-026)", () => {
  it("combina perfil y excepciones", () => {
    const effective = combineEffective([1, 2, 3], [
      { per_id: 2, usp_granted: 0 },
      { per_id: 9, usp_granted: 1 },
    ]);
    expect([...effective].sort()).toEqual([1, 3, 9]);
  });

  it("una lista vacía o un id indefinido no concede nada", async () => {
    await expect(hasEffectivePermission({ useId: testId(1), proId: testId(1) }, [])).resolves.toBe(false);
    await expect(hasEffectivePermission({ useId: testId(1), proId: testId(1) }, undefined)).resolves.toBe(false);
  });

  it("una lista exige cualquiera de los permisos", async () => {
    prismaMock.tbl_profile_permissions.findMany.mockResolvedValue([{ per_id: 20 }]);
    prismaMock.tbl_user_permissions.findMany.mockResolvedValue([]);
    await expect(hasEffectivePermission({ useId: testId(1), proId: testId(1) }, [10, 20])).resolves.toBe(true);
  });
});
