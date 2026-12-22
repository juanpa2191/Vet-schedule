// requirePlatform y la contraseña temporal en requirePermission (ADR-0015).
import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/common/services/effectivePermissions.service.js", () => ({
  hasEffectivePermission: jest.fn().mockResolvedValue(true),
}));
const { requirePlatform } = await import("../../../src/common/middlewares/requirePlatform.middleware.js");
const { requirePermission, MUST_CHANGE_PASSWORD } = await import("../../../src/common/middlewares/requirePermission.middleware.js");
const { PLATFORM_CLINIC_ID } = await import("../../../src/common/constants/platform.constants.js");

const run = async (middleware, req) => {
  const next = jest.fn();
  await middleware(req, {}, next);
  return next.mock.calls[0][0];
};

describe("requirePlatform", () => {
  it("deja pasar la sesión de la clínica Plataforma", async () => {
    expect(await run(requirePlatform, { user: { cliId: PLATFORM_CLINIC_ID } })).toBeUndefined();
  });

  it("una sesión de otra clínica recibe 404, aunque tenga el permiso", async () => {
    expect(await run(requirePlatform, { user: { cliId: "00000000-0000-7000-8000-0000000000c1" } })).toMatchObject({ statusCode: 404 });
  });
});

describe("requirePermission con contraseña temporal", () => {
  it("rechaza las rutas de negocio hasta cambiarla", async () => {
    expect(await run(requirePermission(1), { user: { useId: "u", mustChangePassword: true } })).toMatchObject({ statusCode: 403, message: MUST_CHANGE_PASSWORD });
  });

  it("sin la marca, sigue al permiso efectivo", async () => {
    expect(await run(requirePermission(1), { user: { useId: "u", mustChangePassword: false } })).toBeUndefined();
  });
});
