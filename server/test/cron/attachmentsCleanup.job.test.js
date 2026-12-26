// attachments-cleanup (ADR-0020, decisión 6) con la carpeta temporal real de FILES_DIR y Prisma simulado.
import fs from "node:fs";
import path from "node:path";
import { jest } from "@jest/globals";
import { testId } from "../helpers/ids.js";
import { createPrismaMock } from "../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { attachmentsCleanupJob } = await import("../../src/cron/jobs/attachmentsCleanup.job.js");
const { CRON_JOBS } = await import("../../src/cron/index.js");
const storage = await import("../../src/common/services/fileStorage.service.js");
const { ENV } = await import("../../src/common/configs/env.config.js");

const CLINIC = testId(900);
const keyOf = (n) => storage.buildStorageKey({ cliId: CLINIC, attId: testId(n) });
const age = (key, hours) => {
  const when = new Date(Date.now() - hours * 3_600_000);
  fs.utimesSync(path.join(ENV.filesDir, ...key.split("/")), when, when);
};

afterAll(() => fs.rmSync(ENV.filesDir, { recursive: true, force: true }));

describe("attachments-cleanup", () => {
  it("está programada a las 8:00 UTC (3:00 en Colombia)", () => {
    expect(CRON_JOBS.find((job) => job.name === "attachments-cleanup")).toEqual(expect.objectContaining({ schedule: "0 8 * * *" }));
  });

  it("borra solo los archivos de más de 24 horas que no tienen fila; consulta sin alcance de clínica", async () => {
    const withRow = keyOf(1);
    const orphan = keyOf(2);
    const recentOrphan = keyOf(3);
    for (const key of [withRow, orphan, recentOrphan]) await storage.saveFile({ key, buffer: Buffer.from(key) });
    age(withRow, 30);
    age(orphan, 30);
    age(recentOrphan, 2);
    prismaMock.tbl_attachments.findMany.mockResolvedValue([{ att_storage_key: withRow }]);
    prismaMock.tbl_conversation_messages.findMany.mockResolvedValue([]);

    const result = await attachmentsCleanupJob();

    expect(result).toEqual({ deleted: 1, temporaries: 0 });
    expect(await storage.fileExists(withRow)).toBe(true);
    expect(await storage.fileExists(orphan)).toBe(false);
    expect(await storage.fileExists(recentOrphan)).toBe(true);
    expect(prismaMock.tbl_attachments.findMany).toHaveBeenCalledWith({ where: { att_storage_key: { in: expect.arrayContaining([withRow, orphan]) } }, select: { att_storage_key: true } });
  });

  it("no borra el archivo de un mensaje de WhatsApp recibido (ADR-0023): también tiene fila", async () => {
    const received = keyOf(4);
    await storage.saveFile({ key: received, buffer: Buffer.from(received) });
    age(received, 30);
    prismaMock.tbl_attachments.findMany.mockResolvedValue([]);
    prismaMock.tbl_conversation_messages.findMany.mockResolvedValue([{ cms_file_key: received }]);

    await attachmentsCleanupJob();

    expect(await storage.fileExists(received)).toBe(true);
    expect(prismaMock.tbl_conversation_messages.findMany).toHaveBeenCalledWith({ where: { cms_file_key: { in: expect.arrayContaining([received]) } }, select: { cms_file_key: true } });
  });
});
