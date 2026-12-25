import crypto from "node:crypto";
import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
const storageMock = {
  buildStorageKey: jest.fn(({ cliId, attId }) => `${cliId}/2026/12/${attId}`),
  saveFile: jest.fn().mockResolvedValue(undefined),
  deleteFile: jest.fn().mockResolvedValue(undefined),
  readStoredFile: jest.fn(),
};
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
jest.unstable_mockModule("../../../../src/common/services/fileStorage.service.js", () => storageMock);
const service = await import("../../../../src/modules/clinical/attachments/attachments.service.js");
const { payloadHash } = await import("../../../../src/common/services/idempotency.service.js");
const { uploadAttachmentSchema, voidAttachmentSchema } = await import("../../../../src/modules/clinical/attachments/attachments.validation.js");

const CLINIC = testId(900);
const USER = testId(2);
const PET = testId(50);
const OTHER_PET = testId(51);
const CLR = testId(70);
const OLD_PHOTO = testId(80);
const KEY = "11111111-1111-4111-8111-111111111111";
const ctx = { useId: USER, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PDF = Buffer.from("%PDF-1.4\n%%EOF\n");
const file = (buffer = JPEG, originalname = "herida.jpg") => ({ buffer, originalname, size: buffer.length });
const upload = (extra = {}) => ({ petId: PET, clrId: CLR, category: "PHOTO", title: "Herida", takenOn: null, file: file(), ctx, idempotencyKey: null, ...extra });

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, query: {}, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  storageMock.saveFile.mockResolvedValue(undefined);
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, att_id_photo: null });
  prismaMock.tbl_clinical_records.findUnique.mockResolvedValue({ clr_id: CLR, cli_id: CLINIC, pet_id: PET, clr_state: "CLOSED" });
  prismaMock.tbl_attachments.count.mockResolvedValue(0);
  prismaMock.tbl_attachments.create.mockImplementation(({ data }) => Promise.resolve(data));
  prismaMock.tbl_attachments.findUnique.mockResolvedValue(null);
  prismaMock.tbl_attachments.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.tbl_clinical_record_history.create.mockResolvedValue({});
  prismaMock.tbl_pets.update.mockResolvedValue({});
  prismaMock.tbl_pets.updateMany.mockResolvedValue({ count: 0 });
});

describe("subir un adjunto (ADR-0020, decisión 6)", () => {
  it("escribe el archivo y después la fila, la línea ATTACH y la bitácora, bajo el bloqueo del registro", async () => {
    const result = await service.uploadAttachment(upload());
    expect(result).toEqual({ message: "Adjunto guardado.", attId: expect.any(String) });
    expect(storageMock.saveFile).toHaveBeenCalledWith({ key: `${CLINIC}/2026/12/${result.attId}`, buffer: JPEG });
    expect(storageMock.saveFile.mock.invocationCallOrder[0]).toBeLessThan(prismaMock.$transaction.mock.invocationCallOrder[0]);
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toContain("FROM tbl_clinical_records");
    expect(prismaMock.tbl_attachments.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        att_id: result.attId,
        cli_id: CLINIC,
        pet_id: PET,
        clr_id: CLR,
        att_category: "PHOTO",
        att_mime: "image/jpeg",
        att_size: JPEG.length,
        att_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
        att_storage_key: `${CLINIC}/2026/12/${result.attId}`,
        att_original_name: "herida.jpg",
        att_state: "ACTIVE",
      })
    );
    expect(prismaMock.tbl_clinical_record_history.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ clr_id: CLR, crh_action: "ATTACH", crh_state_from: "CLOSED", crh_state_to: "CLOSED", crh_operation_id: "op-1" })
    );
    const audits = prismaMock.tbl_audit_log.createMany.mock.calls.map(([{ data }]) => data[0].aud_entity);
    expect(audits).toEqual(["ADJUNTO", "REGISTRO_CLINICO"]);
    expect(storageMock.deleteFile).not.toHaveBeenCalled();
  });

  it("solo a la mascota bloquea la MASCOTA y no escribe historial de registro", async () => {
    await service.uploadAttachment(upload({ clrId: null, category: "LAB", file: file(PDF, "lab.pdf") }));
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toContain("FROM tbl_pets");
    expect(prismaMock.tbl_attachments.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ clr_id: null, att_mime: "application/pdf" }));
    expect(prismaMock.tbl_clinical_record_history.create).not.toHaveBeenCalled();
  });

  it("si la transacción falla, borra el archivo que escribió", async () => {
    prismaMock.tbl_attachments.create.mockRejectedValueOnce(new Error("se cayó la BD"));
    await expect(service.uploadAttachment(upload())).rejects.toThrow("se cayó la BD");
    const key = storageMock.saveFile.mock.calls[0][0].key;
    expect(storageMock.deleteFile).toHaveBeenCalledWith(key);
  });

  it("un archivo que no es foto ni PDF se rechaza antes de escribir nada", async () => {
    await expect(service.uploadAttachment(upload({ file: file(Buffer.from("texto con nombre .jpg")) }))).rejects.toMatchObject({
      statusCode: 400,
      message: "Solo se aceptan fotos (JPEG, PNG, WebP) o PDF.",
    });
    await expect(service.uploadAttachment(upload({ file: undefined }))).rejects.toMatchObject({ statusCode: 400, message: "Adjunta un archivo." });
    await expect(service.uploadAttachment(upload({ file: file(Buffer.alloc(10 * 1024 * 1024 + 1, 0xff)) }))).rejects.toMatchObject({ statusCode: 413 });
    expect(storageMock.saveFile).not.toHaveBeenCalled();
  });

  it("registro anulado, de otra mascota, de otra clínica o con 20 activos: no escribe el archivo", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce({ clr_id: CLR, cli_id: CLINIC, pet_id: PET, clr_state: "VOIDED" });
    await expect(service.uploadAttachment(upload())).rejects.toMatchObject({ statusCode: 409, message: "No se puede adjuntar a un registro anulado." });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce({ clr_id: CLR, cli_id: CLINIC, pet_id: OTHER_PET, clr_state: "OPEN" });
    await expect(service.uploadAttachment(upload())).rejects.toMatchObject({ statusCode: 400, message: "El registro clínico no es de esta mascota." });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null);
    await expect(service.uploadAttachment(upload())).rejects.toMatchObject({ statusCode: 400, message: "El registro clínico no existe." });
    prismaMock.tbl_attachments.count.mockResolvedValueOnce(20);
    await expect(service.uploadAttachment(upload())).rejects.toMatchObject({ statusCode: 409, message: "Este registro ya tiene 20 adjuntos." });
    prismaMock.tbl_pets.findUnique.mockResolvedValueOnce({ cli_id: testId(901), sta_id: 1 });
    await expect(service.uploadAttachment(upload())).rejects.toMatchObject({ statusCode: 400, message: "La mascota no existe." });
    expect(storageMock.saveFile).not.toHaveBeenCalled();
  });

  it("el tope de 20 se revisa otra vez bajo el bloqueo: si se llenó entre medio, borra el archivo", async () => {
    prismaMock.tbl_attachments.count.mockResolvedValueOnce(19).mockResolvedValueOnce(20);
    await expect(service.uploadAttachment(upload())).rejects.toMatchObject({ statusCode: 409 });
    expect(storageMock.saveFile).toHaveBeenCalledTimes(1);
    expect(storageMock.deleteFile).toHaveBeenCalledWith(storageMock.saveFile.mock.calls[0][0].key);
  });

  it("una fecha de examen futura se rechaza", async () => {
    await expect(service.uploadAttachment(upload({ takenOn: "2999-01-01" }))).rejects.toMatchObject({ statusCode: 400 });
    expect(storageMock.saveFile).not.toHaveBeenCalled();
  });

  it("la misma clave de idempotencia devuelve el mismo adjunto sin escribir otro archivo", async () => {
    let stored = null;
    prismaMock.tbl_attachments.create.mockImplementation(({ data }) => {
      stored = data;
      return Promise.resolve(data);
    });
    prismaMock.tbl_attachments.findUnique.mockImplementation(() => Promise.resolve(stored));
    const first = await service.uploadAttachment(upload({ idempotencyKey: KEY }));
    const again = await service.uploadAttachment(upload({ idempotencyKey: KEY }));
    expect(again).toEqual(first);
    expect(storageMock.saveFile).toHaveBeenCalledTimes(1);
  });

  it("la que pierde la carrera con la misma clave borra su archivo duplicado y devuelve el ganador", async () => {
    const sha256 = crypto.createHash("sha256").update(JPEG).digest("hex");
    const hash = payloadHash({ petId: PET, clrId: CLR, category: "PHOTO", title: "Herida", takenOn: null, sha256, size: JPEG.length });
    const winner = { att_id: testId(99), att_category: "PHOTO", att_idempotency_hash: hash, att_create_by: USER };
    // Antes de ejecutar no hay fila; la creación choca con el UNIQUE de la clave; después aparece el ganador.
    prismaMock.tbl_attachments.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);
    prismaMock.tbl_attachments.create.mockRejectedValueOnce(Object.assign(new Error("Unique constraint"), { code: "P2002" }));
    await expect(service.uploadAttachment(upload({ idempotencyKey: KEY }))).resolves.toEqual({ message: "Adjunto guardado.", attId: winner.att_id });
    expect(storageMock.deleteFile).toHaveBeenCalledWith(storageMock.saveFile.mock.calls[0][0].key);
  });
});

describe("anular un adjunto (decisión 8)", () => {
  const row = { att_id: testId(60), pet_id: PET, clr_id: CLR, att_state: "ACTIVE", att_title: null, att_original_name: "lab.pdf" };

  it("actualización condicionada a ACTIVE, línea DETACH con motivo y bitácora", async () => {
    prismaMock.tbl_attachments.findFirst.mockResolvedValue(row);
    await expect(service.voidAttachment({ attId: row.att_id, reason: "  Equivocado  ", ctx })).resolves.toEqual({ message: "Adjunto anulado." });
    expect(prismaMock.tbl_attachments.updateMany).toHaveBeenCalledWith({
      where: { att_id: row.att_id, cli_id: CLINIC, att_state: "ACTIVE" },
      data: expect.objectContaining({ att_state: "VOIDED", att_void_reason: "Equivocado", att_voided_by: USER }),
    });
    expect(prismaMock.tbl_clinical_record_history.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ crh_action: "DETACH", crh_reason: "Equivocado" }));
  });

  it("anular otra vez responde 409; otra clínica, 404; motivo corto, 400", async () => {
    prismaMock.tbl_attachments.findFirst.mockResolvedValue(row);
    prismaMock.tbl_attachments.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.voidAttachment({ attId: row.att_id, reason: "Equivocado", ctx })).rejects.toMatchObject({ statusCode: 409, message: "El adjunto ya estaba anulado." });
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce(null);
    await expect(service.voidAttachment({ attId: row.att_id, reason: "Equivocado", ctx })).rejects.toMatchObject({ statusCode: 404 });
    expect(() => service.voidAttachment({ attId: row.att_id, reason: "no", ctx })).toThrow("El motivo debe tener entre 3 y 300 caracteres.");
    expect(prismaMock.tbl_clinical_record_history.create).not.toHaveBeenCalled();
  });

  it("si era la foto vigente, la mascota queda sin foto", async () => {
    prismaMock.tbl_attachments.findFirst.mockResolvedValue({ ...row, clr_id: null });
    prismaMock.tbl_pets.updateMany.mockResolvedValueOnce({ count: 1 });
    await service.voidAttachment({ attId: row.att_id, reason: "Equivocada", ctx });
    expect(prismaMock.tbl_pets.updateMany).toHaveBeenCalledWith({ where: { pet_id: PET, cli_id: CLINIC, att_id_photo: row.att_id }, data: expect.objectContaining({ att_id_photo: null }) });
    expect(prismaMock.tbl_clinical_record_history.create).not.toHaveBeenCalled();
  });
});

describe("foto de la mascota (decisión 9)", () => {
  it("crea el PET_PHOTO, anula la anterior con su motivo y apunta la nueva, bajo el bloqueo de la MASCOTA", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, att_id_photo: OLD_PHOTO });
    prismaMock.tbl_attachments.findUnique.mockImplementation(({ where }) => Promise.resolve(where.att_id === OLD_PHOTO ? { att_id: OLD_PHOTO, att_state: "ACTIVE" } : null));
    const result = await service.savePetPhoto({ petId: PET, file: file(), ctx, idempotencyKey: null });
    expect(result).toEqual({ message: "Foto guardada.", attId: expect.any(String) });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toContain("FROM tbl_pets");
    expect(prismaMock.tbl_attachments.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ att_category: "PET_PHOTO", clr_id: null }));
    expect(prismaMock.tbl_attachments.updateMany).toHaveBeenCalledWith({
      where: { att_id: OLD_PHOTO, cli_id: CLINIC, att_state: "ACTIVE" },
      data: expect.objectContaining({ att_state: "VOIDED", att_void_reason: "Reemplazada por una foto nueva." }),
    });
    expect(prismaMock.tbl_pets.update).toHaveBeenCalledWith({ where: { pet_id: PET }, data: { att_id_photo: result.attId, pet_update_by: USER } });
  });

  it("un PDF no es foto; una mascota de otra clínica responde 404", async () => {
    await expect(service.savePetPhoto({ petId: PET, file: file(PDF), ctx })).rejects.toMatchObject({ statusCode: 400, message: "La foto debe ser JPEG, PNG o WebP." });
    prismaMock.tbl_pets.findUnique.mockResolvedValueOnce({ cli_id: testId(901), sta_id: 1 });
    await expect(service.savePetPhoto({ petId: PET, file: file(), ctx })).rejects.toMatchObject({ statusCode: 404 });
    expect(storageMock.saveFile).not.toHaveBeenCalled();
  });

  it("para el carnet: JPEG o PNG del disco; WebP, sin foto o sin archivo → null", async () => {
    expect(await service.readPetPhotoForPdf(null, ctx)).toBeNull();
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce({ att_id: OLD_PHOTO, att_mime: "image/webp", att_storage_key: "k" });
    expect(await service.readPetPhotoForPdf(OLD_PHOTO, ctx)).toBeNull();
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce({ att_id: OLD_PHOTO, att_mime: "image/png", att_storage_key: "k" });
    storageMock.readStoredFile.mockResolvedValueOnce(JPEG);
    expect(await service.readPetPhotoForPdf(OLD_PHOTO, ctx)).toBe(JPEG);
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce({ att_id: OLD_PHOTO, att_mime: "image/png", att_storage_key: "k" });
    storageMock.readStoredFile.mockResolvedValueOnce(null);
    expect(await service.readPetPhotoForPdf(OLD_PHOTO, ctx)).toBeNull();
  });
});

describe("listar y leer", () => {
  it("solo activos y sin fotos de perfil; con anulados solo para quien puede anular", async () => {
    prismaMock.tbl_attachments.findMany.mockResolvedValue([]);
    prismaMock.tbl_attachments.count.mockResolvedValue(0);
    await service.listAttachments({ petId: PET, includeVoided: true }, ctx, { canSeeVoided: false });
    expect(prismaMock.tbl_attachments.findMany.mock.calls[0][0].where.AND).toEqual([
      { cli_id: CLINIC, pet_id: PET },
      { att_category: { not: "PET_PHOTO" } },
      { att_state: "ACTIVE" },
    ]);
    await service.listAttachments({ petId: PET, clrId: CLR, category: "LAB", includeVoided: true }, ctx, { canSeeVoided: true });
    expect(prismaMock.tbl_attachments.findMany.mock.calls[1][0].where.AND).toEqual([{ cli_id: CLINIC, pet_id: PET }, { clr_id: CLR }, { att_category: "LAB" }]);
  });

  it("la fila de un archivo de otra clínica, o anulado sin permiso, responde 404", async () => {
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce(null);
    await expect(service.getAttachmentFileRow(testId(60), ctx)).rejects.toMatchObject({ statusCode: 404 });
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce({ att_id: testId(60), att_state: "VOIDED" });
    await expect(service.getAttachmentFileRow(testId(60), ctx)).rejects.toMatchObject({ statusCode: 404 });
    prismaMock.tbl_attachments.findFirst.mockResolvedValueOnce({ att_id: testId(60), att_state: "VOIDED" });
    await expect(service.getAttachmentFileRow(testId(60), ctx, { canSeeVoided: true })).resolves.toEqual({ att_id: testId(60), att_state: "VOIDED" });
  });

  it("espacio por clínica: suma de att_size agrupada", async () => {
    prismaMock.tbl_attachments.groupBy.mockResolvedValueOnce([{ cli_id: CLINIC, _sum: { att_size: 1500 } }]);
    const result = await service.storageBytesByClinic([CLINIC, testId(901)]);
    expect([...result]).toEqual([[CLINIC, 1500]]);
    expect(await service.storageBytesByClinic([])).toEqual(new Map());
  });
});

describe("validación de la subida", () => {
  it("categoría de la lista (PET_PHOTO no), título hasta 120, fecha válida y clave obligatoria", async () => {
    expect(await runSchema(uploadAttachmentSchema, { petId: PET, category: "PHOTO" })).toEqual([]);
    expect(await runSchema(uploadAttachmentSchema, { petId: PET, category: "PET_PHOTO" })).toEqual(["Elige la categoría: foto, laboratorio, imagen diagnóstica, documento u otro."]);
    expect(await runSchema(uploadAttachmentSchema, { petId: PET, category: "LAB", title: "x".repeat(121), takenOn: "2026-13-01" })).toEqual([
      "El título admite hasta 120 caracteres.",
      "La fecha del examen o de la foto no es válida.",
    ]);
    expect(await runSchema(uploadAttachmentSchema, { petId: PET, category: "LAB" }, {})).toEqual(["Falta el encabezado Idempotency-Key (UUID) para subir."]);
    expect(await runSchema(voidAttachmentSchema, { attId: testId(60), reason: "ab" })).toEqual(["El motivo debe tener entre 3 y 300 caracteres."]);
  });
});
