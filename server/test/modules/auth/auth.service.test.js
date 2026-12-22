import { jest } from "@jest/globals";
import { testId } from "../../helpers/ids.js";
import bcrypt from "bcryptjs";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { login, lockDurationFor, INVALID_CREDENTIALS, registerFailedLogin, updatePassword } = await import("../../../src/modules/auth/auth.service.js");

const hash = bcrypt.hashSync("correcta123", 4);
const activeUser = (extra = {}) => ({ use_id: testId(3), use_password: hash, sta_id: 1, tbl_login_attempts: null, tbl_clinics: { sta_id: 1 }, ...extra });

describe("login (DEC-003)", () => {
  beforeEach(() => {
    prismaMock.tbl_login_attempts.upsert.mockResolvedValue({ lat_failed_count: 1, lat_lock_count: 0 });
    prismaMock.tbl_sessions.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.tbl_sessions.create.mockResolvedValue({});
    prismaMock.tbl_login_attempts.deleteMany.mockResolvedValue({ count: 0 });
  });

  it("usuario inexistente: mismo mensaje y 401", async () => {
    prismaMock.tbl_users.findFirst.mockResolvedValue(null);
    await expect(login({ email: "x@y.com", password: "a" })).rejects.toMatchObject({ statusCode: 401, message: INVALID_CREDENTIALS });
  });

  it("contraseña incorrecta: mismo mensaje, cuenta el fallo", async () => {
    prismaMock.tbl_users.findFirst.mockResolvedValue(activeUser());
    await expect(login({ email: "a@b.com", password: "mala" })).rejects.toMatchObject({ statusCode: 401, message: INVALID_CREDENTIALS });
    expect(prismaMock.tbl_login_attempts.upsert).toHaveBeenCalled();
  });

  it("cuenta bloqueada: ni la contraseña correcta entra, y no alarga el bloqueo", async () => {
    prismaMock.tbl_login_attempts.upsert.mockClear();
    prismaMock.tbl_users.findFirst.mockResolvedValue(activeUser({ tbl_login_attempts: { lat_locked_until: new Date(Date.now() + 60_000) } }));
    await expect(login({ email: "a@b.com", password: "correcta123" })).rejects.toMatchObject({ message: INVALID_CREDENTIALS });
    expect(prismaMock.tbl_login_attempts.upsert).not.toHaveBeenCalled();
  });

  it("usuario inactivo con la contraseña correcta: mismo mensaje", async () => {
    prismaMock.tbl_users.findFirst.mockResolvedValue(activeUser({ sta_id: 2 }));
    await expect(login({ email: "a@b.com", password: "correcta123" })).rejects.toMatchObject({ message: INVALID_CREDENTIALS });
  });

  it("usuario de una clínica suspendida (ADR-0015): mismo mensaje y cuenta el fallo", async () => {
    prismaMock.tbl_login_attempts.upsert.mockClear();
    prismaMock.tbl_users.findFirst.mockResolvedValue(activeUser({ tbl_clinics: { sta_id: 2 } }));
    await expect(login({ email: "a@b.com", password: "correcta123" })).rejects.toMatchObject({ statusCode: 401, message: INVALID_CREDENTIALS });
    expect(prismaMock.tbl_login_attempts.upsert).toHaveBeenCalled();
  });

  it("login correcto crea una sesión y no devuelve el hash", async () => {
    prismaMock.tbl_users.findFirst.mockResolvedValue(activeUser());
    const result = await login({ email: "a@b.com", password: "correcta123", ip: "::1" });
    expect(result).toMatchObject({ useId: testId(3), sid: expect.any(String), refreshToken: expect.any(String) });
    expect(JSON.stringify(result)).not.toContain(hash);
  });

  it("el quinto fallo seguido bloquea la cuenta", async () => {
    prismaMock.tbl_login_attempts.upsert.mockResolvedValue({ lat_failed_count: 5, lat_lock_count: 0 });
    prismaMock.tbl_login_attempts.update.mockResolvedValue({});
    await registerFailedLogin(testId(3), { useId: null, ip: null, operationId: "op" }, "Contraseña incorrecta");
    expect(prismaMock.tbl_login_attempts.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ lat_lock_count: 1 }) }));
  });
});

describe("lockDurationFor", () => {
  it("15 min, luego el doble, con tope de 24 h", () => {
    expect(lockDurationFor(1)).toBe(15 * 60_000);
    expect(lockDurationFor(2)).toBe(30 * 60_000);
    expect(lockDurationFor(20)).toBe(24 * 60 * 60_000);
  });
});

describe("updatePassword (ADR-0001, decisión 12)", () => {
  it("exige la contraseña actual", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ use_password: hash });
    await expect(updatePassword({ currentPassword: "mala", newPassword: "nueva1234", ctx: { useId: testId(3), operationId: "o" }, sid: "s" })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("cierra las demás sesiones y conserva la actual", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ use_password: hash });
    prismaMock.tbl_users.update.mockResolvedValue({});
    prismaMock.tbl_sessions.deleteMany.mockResolvedValue({ count: 2 });
    await updatePassword({ currentPassword: "correcta123", newPassword: "nueva1234", ctx: { useId: testId(3), operationId: "o" }, sid: "actual" });
    expect(prismaMock.tbl_sessions.deleteMany).toHaveBeenCalledWith({ where: { use_id: testId(3), ses_key: { not: "actual" } } });
  });

  it("quita la marca de contraseña temporal (ADR-0015)", async () => {
    prismaMock.tbl_users.findUnique.mockResolvedValue({ use_password: hash });
    prismaMock.tbl_users.update.mockClear();
    await updatePassword({ currentPassword: "correcta123", newPassword: "nueva1234", ctx: { useId: testId(3), operationId: "o" }, sid: "actual" });
    expect(prismaMock.tbl_users.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ use_must_change_password: false }) }));
  });
});
