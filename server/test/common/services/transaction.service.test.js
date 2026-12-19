import { jest } from "@jest/globals";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createPrismaMock } from "../../helpers/prisma.mock.js";
import { deadlock, lockWaitTimeout } from "../../helpers/dbErrors.fixtures.js";
import { testId } from "../../helpers/ids.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));

const { withLockedTransaction, withTransaction, LOCK_ORDER, LOCKABLE } = await import("../../../src/common/services/transaction.service.js");

describe("transaction.service (ADR-0004, DEC-012, DEC-015)", () => {
  it("declara REPEATABLE READ y fija la espera de bloqueo en 3 s antes de todo", async () => {
    await withTransaction(async () => "ok");
    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ isolationLevel: "RepeatableRead" }));
    expect(prismaMock.$executeRawUnsafe).toHaveBeenCalledWith(expect.stringContaining("innodb_lock_wait_timeout = 3"));
  });

  it("bloquea como primera sentencia, en el orden de LOCK_ORDER y por id ascendente", async () => {
    const calls = [];
    prismaMock.$queryRawUnsafe.mockImplementation((sql, ...ids) => {
      calls.push({ sql, ids });
      return Promise.resolve(ids.map((id) => ({ id })));
    });
    const fn = jest.fn(async (_tx, locked) => locked);
    const locked = await withLockedTransaction({ USUARIO: [testId(9), testId(3).toUpperCase()], PERFIL: testId(5) }, fn);

    expect(calls.map((c) => c.sql.match(/FROM (\w+)/)[1])).toEqual(["tbl_profiles", "tbl_users"]);
    expect(calls[1].ids).toEqual([testId(3), testId(9)]);
    expect(calls.every((c) => c.sql.includes("FOR UPDATE"))).toBe(true);
    expect(locked).toEqual({ PERFIL: [testId(5)], USUARIO: [testId(3), testId(9)] });
  });

  it("rechaza un id que no es UUID en una entidad de ids UUID (ADR-0014)", () => {
    prismaMock.$transaction.mockClear();
    expect(() => withLockedTransaction({ USUARIO: 1 }, async () => {})).toThrow(/Id inválido/);
    expect(() => withLockedTransaction({ PERFIL: "no-es-un-id" }, async () => {})).toThrow(/Id inválido/);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rechaza una entidad que no está en LOCK_ORDER/LOCKABLE antes de abrir la transacción", () => {
    prismaMock.$transaction.mockClear();
    expect(() => withLockedTransaction({ FACTURA: 1 }, async () => {})).toThrow(/no registrada/);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("toda entidad de LOCK_ORDER está en LOCKABLE", () => {
    expect(LOCK_ORDER.filter((entity) => !LOCKABLE[entity])).toEqual([]);
  });

  it("reintenta un interbloqueo solo si la operación es idempotente, hasta 2 veces", async () => {
    prismaMock.$transaction.mockRejectedValueOnce(deadlock()).mockRejectedValueOnce(deadlock());
    await expect(withTransaction(async () => "listo", { idempotent: true })).resolves.toBe("listo");

    prismaMock.$transaction.mockClear();
    prismaMock.$transaction.mockRejectedValueOnce(deadlock());
    await expect(withTransaction(async () => "x")).rejects.toMatchObject({ code: "P2010" });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it("nunca reintenta una espera de bloqueo agotada", async () => {
    prismaMock.$transaction.mockClear();
    prismaMock.$transaction.mockRejectedValueOnce(lockWaitTimeout());
    await expect(withTransaction(async () => "x", { idempotent: true })).rejects.toBeDefined();
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });
});

// Test de arquitectura (DEC-001, DEC-012): ningún otro archivo abre transacciones ni accede a la BD por otra vía.
const SRC = fileURLToPath(new URL("../../../src", import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
// Excepción declarada: el aprovisionamiento de desarrollo usa el driver directo (DEC-037).
const ALLOWED_DRIVER = new Set(["bootstrap/dbProvision.js"]);

describe("arquitectura de acceso a datos", () => {
  const files = walk(SRC)
    .filter((file) => file.endsWith(".js"))
    .map((file) => ({ rel: relative(SRC, file).replaceAll("\\", "/"), text: readFileSync(file, "utf8") }));

  it("prisma.$transaction solo aparece en transaction.service.js", () => {
    const offenders = files.filter((f) => /\.\$transaction\s*\(/.test(f.text) && f.rel !== "common/services/transaction.service.js");
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("nadie importa mysql2, executeQuery o getConnection, ni el driver mariadb fuera de la excepción", () => {
    const offenders = files.filter(
      (f) =>
        /from\s+["']mysql2/.test(f.text) ||
        /\bexecuteQuery\b|\bgetConnection\b/.test(f.text) ||
        (/from\s+["']mariadb["']/.test(f.text) && !ALLOWED_DRIVER.has(f.rel))
    );
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });
});
