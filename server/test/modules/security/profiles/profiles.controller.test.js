import { jest } from "@jest/globals";

const saveProfile = jest.fn().mockResolvedValue({ message: "ok" });
jest.unstable_mockModule("../../../../src/modules/security/profiles/profiles.service.js", () => ({ saveProfile }));
const { saveProfileController } = await import("../../../../src/modules/security/profiles/profiles.controller.js");

describe("profiles.controller (DEC-005)", () => {
  it("ignora un autor falsificado en el body: el autor sale de req.user", async () => {
    const req = {
      user: { useId: 4 },
      ip: "::1",
      body: { proId: 2, name: "X", useBy: 99, updatedBy: 99, useId: 99 },
      get: () => null,
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await saveProfileController(req, res, jest.fn());
    expect(saveProfile.mock.calls[0][0].ctx.useId).toBe(4);
    expect(saveProfile.mock.calls[0][0]).not.toHaveProperty("useBy");
  });
});
