// upload.middleware con una app de Express real y fetch de Node: multipart de verdad.
import express from "express";
import { uploadSingleFile } from "../../../src/common/middlewares/upload.middleware.js";

let server;
let baseUrl;

beforeAll(async () => {
  const app = express();
  app.disable("x-powered-by");
  app.post("/upload", uploadSingleFile({ maxBytes: 1024, sizeMessage: "El archivo pesa más de 10 MB." }), (req, res) =>
    res.json({ size: req.file?.size ?? null, name: req.file?.originalname ?? null, body: { ...req.body } })
  );
  server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

const send = async (build) => {
  const form = new FormData();
  build(form);
  const res = await fetch(`${baseUrl}/upload`, { method: "POST", body: form });
  return { status: res.status, body: await res.json() };
};

describe("upload.middleware (ADR-0020, decisión 4)", () => {
  it("deja el archivo en memoria y los campos en el body, con el nombre en UTF-8", async () => {
    const res = await send((form) => {
      form.append("petId", "abc");
      form.append("file", new Blob([Buffer.alloc(100)]), "Exámen ñ.pdf");
    });
    expect(res).toEqual({ status: 200, body: { size: 100, name: "Exámen ñ.pdf", body: { petId: "abc" } } });
  });

  it("un archivo más grande que el límite responde 413 con el mensaje", async () => {
    const res = await send((form) => form.append("file", new Blob([Buffer.alloc(2048)]), "grande.jpg"));
    expect(res).toEqual({ status: 413, body: { success: false, message: "El archivo pesa más de 10 MB." } });
  });

  it("dos archivos u otro campo de archivo responden 400", async () => {
    const two = await send((form) => {
      form.append("file", new Blob(["a"]), "a.jpg");
      form.append("file", new Blob(["b"]), "b.jpg");
    });
    expect(two).toEqual({ status: 400, body: { success: false, message: "Envía un solo archivo en el campo file." } });
    const other = await send((form) => form.append("foto", new Blob(["a"]), "a.jpg"));
    expect(other.status).toBe(400);
  });

  it("sin archivo, sigue sin req.file (el service responde)", async () => {
    const res = await send((form) => form.append("petId", "abc"));
    expect(res).toEqual({ status: 200, body: { size: null, name: null, body: { petId: "abc" } } });
  });
});
