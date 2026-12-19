import { jest } from "@jest/globals";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { desiredToExceptions } = await import("../../../../src/modules/security/permissions/permissions.service.js");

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
