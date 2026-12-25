// fileStorage.service (DEC-049) contra una carpeta temporal real: FILES_DIR de test/helpers/setupEnv.js.
import fs from "node:fs";
import path from "node:path";
import { testId } from "../../helpers/ids.js";

const storage = await import("../../../src/common/services/fileStorage.service.js");
const { ENV } = await import("../../../src/common/configs/env.config.js");

const CLINIC = testId(900);
const ATT = testId(70);
const readStream = (stream) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });

afterAll(() => fs.rmSync(ENV.filesDir, { recursive: true, force: true }));

describe("fileStorage.service (ADR-0020, DEC-049)", () => {
  it("FILES_DIR sale del entorno y existe", () => {
    expect(ENV.filesDir).toBe(path.resolve(process.env.FILES_DIR));
    expect(fs.existsSync(ENV.filesDir)).toBe(true);
  });

  it("la clave es <cli_id>/<año>/<mes>/<att_id>, con el mes en UTC", () => {
    expect(storage.buildStorageKey({ cliId: CLINIC, attId: ATT, date: new Date("2026-01-31T23:30:00Z") })).toBe(`${CLINIC}/2026/01/${ATT}`);
    expect(() => storage.buildStorageKey({ cliId: "../otra", attId: ATT })).toThrow("Clave de almacenamiento inválida.");
  });

  it("guarda, lee, dice si existe y borra; sin temporales al terminar", async () => {
    const key = storage.buildStorageKey({ cliId: CLINIC, attId: ATT, date: new Date("2026-12-25T00:00:00Z") });
    const content = Buffer.from("contenido de prueba");
    await storage.saveFile({ key, buffer: content });
    const full = path.join(ENV.filesDir, CLINIC, "2026", "12", ATT);
    expect(fs.readFileSync(full)).toEqual(content);
    expect(fs.readdirSync(path.dirname(full))).toEqual([ATT]);
    expect(await storage.fileExists(key)).toBe(true);
    expect(await readStream(storage.readFileStream(key))).toEqual(content);
    expect(await storage.readStoredFile(key)).toEqual(content);
    await storage.deleteFile(key);
    expect(await storage.fileExists(key)).toBe(false);
    expect(await storage.readStoredFile(key)).toBeNull();
    await expect(storage.deleteFile(key)).resolves.toBeUndefined();
  });

  it.each([["../../etc/passwd"], ["/etc/passwd"], [`${CLINIC}/../../x`], ["a/./b"], ["A/B"], ["a b"], ["a\\b"], [""], [null], ["a".repeat(201)]])(
    "rechaza la clave %p (fuera de FILES_DIR o con caracteres raros)",
    async (key) => {
      await expect(storage.saveFile({ key, buffer: Buffer.from("x") })).rejects.toThrow("Clave de almacenamiento inválida.");
      await expect(storage.fileExists(key)).rejects.toThrow("Clave de almacenamiento inválida.");
      expect(() => storage.readFileStream(key)).toThrow("Clave de almacenamiento inválida.");
      await expect(storage.deleteFile(key)).rejects.toThrow("Clave de almacenamiento inválida.");
    }
  );

  it("lista los archivos más viejos que la fecha y borra los temporales viejos", async () => {
    const oldKey = storage.buildStorageKey({ cliId: CLINIC, attId: testId(71) });
    const newKey = storage.buildStorageKey({ cliId: CLINIC, attId: testId(72) });
    await storage.saveFile({ key: oldKey, buffer: Buffer.from("viejo") });
    await storage.saveFile({ key: newKey, buffer: Buffer.from("nuevo") });
    const oldFull = path.join(ENV.filesDir, ...oldKey.split("/"));
    const temp = `${oldFull}.tmp-abc`;
    fs.writeFileSync(temp, "a medias");
    const past = new Date(Date.now() - 48 * 3_600_000);
    fs.utimesSync(oldFull, past, past);
    fs.utimesSync(temp, past, past);

    const { files, temporaries } = await storage.listStoredFiles({ olderThan: new Date(Date.now() - 24 * 3_600_000) });
    expect(files.map((file) => file.key)).toEqual([oldKey]);
    expect(temporaries).toBe(1);
    expect(fs.existsSync(temp)).toBe(false);
    expect(await storage.fileExists(oldKey)).toBe(true);
  });
});
