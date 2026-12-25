// Descarga de un adjunto (ADR-0020, decisión 10) con Express y helmet reales: los encabezados del
// archivo ganan a los de helmet, y un archivo que falta en el disco responde 404 sin revelar nada.
import { jest } from "@jest/globals";
import express from "express";
import helmet from "helmet";
import { testId } from "../../../helpers/ids.js";

const serviceMock = { getAttachmentFileRow: jest.fn(), getPetPhotoRow: jest.fn() };
jest.unstable_mockModule("../../../../src/modules/clinical/attachments/attachments.service.js", () => serviceMock);
jest.unstable_mockModule("../../../../src/common/services/effectivePermissions.service.js", () => ({ hasEffectivePermission: jest.fn().mockResolvedValue(false) }));
const { getAttachmentFileController, getPetPhotoController } = await import("../../../../src/modules/clinical/attachments/attachments.controller.js");
const { getAttachmentFileSchema } = await import("../../../../src/modules/clinical/attachments/attachments.validation.js");
const { validate } = await import("../../../../src/common/middlewares/validate.middleware.js");
const { saveFile, deleteFile } = await import("../../../../src/common/services/fileStorage.service.js");

const CLINIC = testId(900);
const ATT = testId(60);
const KEY = `${CLINIC}/2026/12/${ATT}`;
const PDF = Buffer.from("%PDF-1.4\n%%EOF\n");
const row = { att_id: ATT, att_state: "ACTIVE", att_mime: "application/pdf", att_size: PDF.length, att_original_name: "Exámen <final>.pdf", att_storage_key: KEY };

let server;
let baseUrl;

beforeAll(async () => {
  const app = express();
  app.use(helmet());
  app.use((req, _res, next) => {
    req.user = { useId: testId(2), cliId: CLINIC };
    next();
  });
  app.get("/file", getAttachmentFileSchema, validate, getAttachmentFileController);
  app.get("/photo", getPetPhotoController);
  app.use((err, _req, res, _next) => res.status(err.statusCode ?? 500).json({ message: err.message }));
  server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await saveFile({ key: KEY, buffer: PDF });
});

afterAll(async () => {
  await deleteFile(KEY);
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => serviceMock.getAttachmentFileRow.mockResolvedValue(row));

describe("get_attachment_file", () => {
  it("entrega el archivo con su tipo, nosniff, sin caché, sandbox y nombre limpio", async () => {
    const res = await fetch(`${baseUrl}/file?attId=${ATT}`);
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer())).toEqual(PDF);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
    expect(res.headers.get("content-disposition")).toBe("inline; filename=\"Ex_men final.pdf\"; filename*=UTF-8''Ex%C3%A1men%20final.pdf");
    expect(serviceMock.getAttachmentFileRow).toHaveBeenCalledWith(ATT, expect.objectContaining({ cliId: CLINIC }), { canSeeVoided: false });
  });

  it("download=true lo entrega como attachment", async () => {
    const res = await fetch(`${baseUrl}/file?attId=${ATT}&download=true`);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; /);
  });

  it("una fila sin archivo en el disco responde 404 Archivo no disponible", async () => {
    serviceMock.getAttachmentFileRow.mockResolvedValueOnce({ ...row, att_storage_key: `${CLINIC}/2026/12/${testId(61)}` });
    const res = await fetch(`${baseUrl}/file?attId=${ATT}`);
    expect({ status: res.status, body: await res.json() }).toEqual({ status: 404, body: { message: "Archivo no disponible." } });
  });

  it("lo que responde el service (otra clínica: 404) llega tal cual", async () => {
    serviceMock.getAttachmentFileRow.mockRejectedValueOnce(Object.assign(new Error("No se encontró el adjunto."), { statusCode: 404 }));
    const res = await fetch(`${baseUrl}/file?attId=${ATT}`);
    expect(res.status).toBe(404);
  });

  it("la foto de la mascota sale con los mismos encabezados", async () => {
    serviceMock.getPetPhotoRow.mockResolvedValueOnce({ ...row, att_mime: "image/png" });
    const res = await fetch(`${baseUrl}/photo?petId=${testId(50)}`);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("content-disposition")).toMatch(/^inline; filename="Ex_men final.png"/);
  });
});
