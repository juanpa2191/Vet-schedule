import { jest } from "@jest/globals";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { runIdempotent, payloadHash } = await import("../../../src/common/services/idempotency.service.js");

const target = {
  model: "tbl_profiles",
  keyField: "pro_idempotency_key",
  hashField: "pro_idempotency_hash",
  ownerField: "pro_create_by",
  replay: (row) => ({ message: "Perfil creado.", proId: row.pro_id }),
};
const KEY = "0b6c3f6e-1b7a-4c1e-9f1e-2a3b4c5d6e7f";

describe("runIdempotent (DEC-016)", () => {
  it("con clave nueva ejecuta y pasa la clave y la huella para guardarlas en la fila", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue(null);
    const execute = jest.fn().mockResolvedValue({ proId: testId(7) });
    await runIdempotent({ target, key: KEY, ownerId: testId(1), payload: { name: "A" }, execute });
    expect(execute).toHaveBeenCalledWith({ pro_idempotency_key: KEY, pro_idempotency_hash: payloadHash({ name: "A" }) });
  });

  it("misma clave, mismo contenido y mismo autor: devuelve la respuesta original sin ejecutar", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue({ pro_id: testId(7), pro_create_by: testId(1), pro_idempotency_hash: payloadHash({ name: "A" }) });
    const execute = jest.fn();
    await expect(runIdempotent({ target, key: KEY, ownerId: testId(1), payload: { name: "A" }, execute })).resolves.toEqual({ message: "Perfil creado.", proId: testId(7) });
    expect(execute).not.toHaveBeenCalled();
  });

  it("misma clave con otro contenido u otro autor: 422", async () => {
    prismaMock.tbl_profiles.findUnique.mockResolvedValue({ pro_id: testId(7), pro_create_by: testId(1), pro_idempotency_hash: payloadHash({ name: "A" }) });
    await expect(runIdempotent({ target, key: KEY, ownerId: testId(1), payload: { name: "B" }, execute: jest.fn() })).rejects.toMatchObject({ statusCode: 422 });
    await expect(runIdempotent({ target, key: KEY, ownerId: testId(2), payload: { name: "A" }, execute: jest.fn() })).rejects.toMatchObject({ statusCode: 422 });
  });

  it("si pierde la carrera, devuelve el resultado de la ganadora", async () => {
    prismaMock.tbl_profiles.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ pro_id: testId(9), pro_create_by: testId(1), pro_idempotency_hash: payloadHash({ name: "A" }) });
    const execute = jest.fn().mockRejectedValue(new Error("P2002"));
    await expect(runIdempotent({ target, key: KEY, ownerId: testId(1), payload: { name: "A" }, execute })).resolves.toEqual({ message: "Perfil creado.", proId: testId(9) });
  });

  it("la contraseña nunca entra en la huella", () => {
    expect(payloadHash({ name: "A", password: "x1" })).toBe(payloadHash({ name: "A", password: "otra" }));
  });

  it("sin clave (edición) ejecuta directamente", async () => {
    const execute = jest.fn().mockResolvedValue("ok");
    await expect(runIdempotent({ target, key: null, ownerId: testId(1), payload: {}, execute })).resolves.toBe("ok");
  });
});
