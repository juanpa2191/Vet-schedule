// Recepción de WhatsApp (ADR-0023, decisión 5; fichas 13.5 y 13.6): conversación nueva con ligado al
// propietario único, repetidos ignorados (DOM-35), reapertura, ecos del celular, estados que no
// retroceden y descarga de archivos después del commit con su tipo por el contenido.
import crypto from "node:crypto";
import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

process.env.MESSAGING_SECRETS_KEY = crypto.randomBytes(32).toString("base64");
const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const ingest = await import("../../../../src/modules/clinical/conversations/conversationsIngest.service.js");
const storage = await import("../../../../src/common/services/fileStorage.service.js");
const { ENV } = await import("../../../../src/common/configs/env.config.js");
const fs = await import("node:fs");
const { encryptSecret, MESSAGING_KEY } = await import("../../../../src/common/utils/secrets.utils.js");

const CLINIC = testId(900);
const OWNER = testId(10);
const PET = testId(11);
const CNV = testId(20);
const ctx = { useId: null, cliId: CLINIC, ip: "1.2.3.4", operationId: "op-1" };
const account = { wac_id: testId(30), cli_id: CLINIC, wac_provider: "SIMULATED", wac_phone_number_id: `SIM-${CLINIC}`, wac_state: "ACTIVE", wac_credentials_enc: null };
const TS = "1798210800"; // 2026-12-25T15:00:00Z
const inbound = (extra = {}) => ({ from: "573001234567", id: "wamid.1", timestamp: TS, type: "text", text: { body: "Hola, ¿atienden hoy?" }, ...extra });
const value = (extra = {}) => ({ metadata: { phone_number_id: account.wac_phone_number_id }, contacts: [{ profile: { name: "Laura" }, wa_id: "573001234567" }], messages: [inbound()], ...extra });
const conversationRow = (extra = {}) => ({ cnv_id: CNV, cli_id: CLINIC, cnv_contact: "+573001234567", cnv_state: "OPEN", cnv_last_message_at: new Date("2026-12-25T10:00:00Z"), cnv_last_inbound_at: new Date("2026-12-25T10:00:00Z"), ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(null);
  prismaMock.tbl_conversation_messages.create.mockResolvedValue({});
  prismaMock.tbl_conversation_messages.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.tbl_conversations.findFirst.mockResolvedValue(null);
  prismaMock.tbl_conversations.create.mockImplementation(({ data }) => Promise.resolve(data));
  prismaMock.tbl_conversations.update.mockImplementation(({ where, data }) => Promise.resolve({ cnv_id: where.cnv_id, ...data }));
  prismaMock.tbl_owners.findMany.mockResolvedValue([]);
  prismaMock.tbl_pets.findMany.mockResolvedValue([]);
});

afterAll(() => fs.rmSync(ENV.filesDir, { recursive: true, force: true }));

describe("mensajes recibidos", () => {
  it("crea la conversación OPEN con un no leído y el mensaje RECEIVED sin autor; liga al único propietario activo y a su única mascota", async () => {
    prismaMock.tbl_owners.findMany.mockResolvedValue([{ own_id: OWNER }]);
    prismaMock.tbl_pets.findMany.mockResolvedValue([{ pet_id: PET }]);

    const result = await ingest.ingestChange({ field: "messages", value: value() }, account, ctx);

    const created = prismaMock.tbl_conversations.create.mock.calls[0][0].data;
    expect(created).toEqual(
      expect.objectContaining({ cli_id: CLINIC, cnv_contact: "+573001234567", cnv_contact_name: "Laura", own_id: OWNER, pet_id: PET, cnv_state: "OPEN", cnv_unread: 1, cnv_last_preview: "Hola, ¿atienden hoy?" })
    );
    expect(created.cnv_last_inbound_at.toISOString()).toBe("2026-12-25T15:00:00.000Z");
    expect(prismaMock.tbl_owners.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { cli_id: CLINIC, own_mobile: "+573001234567", sta_id: 1 } }));
    const message = prismaMock.tbl_conversation_messages.create.mock.calls[0][0].data;
    expect(message).toEqual(expect.objectContaining({ cli_id: CLINIC, cms_direction: "IN", cms_type: "TEXT", cms_state: "RECEIVED", cms_provider_id: "wamid.1", cms_text: "Hola, ¿atienden hoy?" }));
    expect(message.use_id_author).toBeUndefined();
    expect(result.cnvIds).toEqual([created.cnv_id]);
    expect(result.media).toEqual([]);
  });

  it("con dos propietarios con ese celular no liga a ninguno (queda Sin identificar)", async () => {
    prismaMock.tbl_owners.findMany.mockResolvedValue([{ own_id: OWNER }, { own_id: testId(12) }]);
    await ingest.ingestChange({ field: "messages", value: value() }, account, ctx);
    expect(prismaMock.tbl_conversations.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ own_id: null, pet_id: null }));
    expect(prismaMock.tbl_pets.findMany).not.toHaveBeenCalled();
  });

  it("liga al propietario pero no elige mascota si tiene dos", async () => {
    prismaMock.tbl_owners.findMany.mockResolvedValue([{ own_id: OWNER }]);
    prismaMock.tbl_pets.findMany.mockResolvedValue([{ pet_id: PET }, { pet_id: testId(13) }]);
    await ingest.ingestChange({ field: "messages", value: value() }, account, ctx);
    expect(prismaMock.tbl_conversations.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ own_id: OWNER, pet_id: null }));
  });

  it("un id de WhatsApp repetido (reintento de Meta) se ignora: no crea ni cambia nada", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue({ cms_id: testId(40) });
    const result = await ingest.ingestChange({ field: "messages", value: value() }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
    expect(prismaMock.tbl_conversations.create).not.toHaveBeenCalled();
    expect(prismaMock.tbl_conversations.update).not.toHaveBeenCalled();
    expect(result.cnvIds).toEqual([]);
  });

  it("un mensaje en una conversación cerrada la reabre, sube los no leídos y mueve la ventana", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversationRow({ cnv_state: "CLOSED" }));
    await ingest.ingestChange({ field: "messages", value: value() }, account, ctx);
    const { where, data } = prismaMock.tbl_conversations.update.mock.calls[0][0];
    expect(where).toEqual({ cnv_id: CNV, cli_id: CLINIC });
    expect(data).toEqual(expect.objectContaining({ cnv_state: "OPEN", cnv_unread: { increment: 1 }, cnv_contact_name: "Laura", cnv_last_preview: "Hola, ¿atienden hoy?" }));
    expect(data.cnv_last_inbound_at.toISOString()).toBe("2026-12-25T15:00:00.000Z");
    expect(prismaMock.tbl_conversations.create).not.toHaveBeenCalled();
    expect(prismaMock.tbl_owners.findMany).not.toHaveBeenCalled();
  });

  it("una foto queda pendiente de descarga con su leyenda; un video queda como aviso UNSUPPORTED", async () => {
    const messages = [
      inbound({ id: "wamid.img", type: "image", image: { id: "media-1", mime_type: "image/jpeg", caption: "La herida" }, text: undefined }),
      inbound({ id: "wamid.vid", type: "video", video: { id: "media-2" }, text: undefined }),
    ];
    const result = await ingest.ingestChange({ field: "messages", value: value({ messages }) }, account, ctx);
    const [image, video] = prismaMock.tbl_conversation_messages.create.mock.calls.map((call) => call[0].data);
    expect(image).toEqual(expect.objectContaining({ cms_type: "IMAGE", cms_text: "La herida" }));
    expect(video).toEqual(expect.objectContaining({ cms_type: "UNSUPPORTED", cms_text: "El propietario envió un video; míralo en el celular." }));
    expect(result.media).toEqual([{ cmsId: image.cms_id, mediaId: "media-1", type: "IMAGE", fileName: null, caption: "La herida" }]);
  });

  it("un remitente que no es un número se descarta", async () => {
    await ingest.ingestChange({ field: "messages", value: value({ messages: [inbound({ from: "nadie" })] }) }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
  });

  it("una cuenta de otra clínica no se procesa en este alcance", async () => {
    await expect(ingest.ingestChange({ field: "messages", value: value() }, { ...account, cli_id: testId(901) }, ctx)).rejects.toThrow("no es de la clínica");
  });
});

describe("ecos del celular (coexistencia)", () => {
  it("lo que la clínica contestó desde el celular entra como OUT, SENT, desde el celular, sin subir no leídos", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversationRow());
    const echoes = [{ from: "573009990000", to: "573001234567", id: "wamid.echo", timestamp: TS, type: "text", text: { body: "Sí, hasta las 6" } }];
    await ingest.ingestChange({ field: "smb_message_echoes", value: { metadata: {}, message_echoes: echoes } }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ cms_direction: "OUT", cms_state: "SENT", cms_from_phone: true, cms_text: "Sí, hasta las 6", cms_provider_id: "wamid.echo" })
    );
    const { data } = prismaMock.tbl_conversations.update.mock.calls[0][0];
    expect(data.cnv_unread).toBeUndefined();
    expect(data.cnv_last_inbound_at).toBeUndefined();
    expect(data.cnv_state).toBeUndefined();
  });
});

describe("estados de los salientes", () => {
  const statusValue = (status, extra = {}) => ({ metadata: {}, statuses: [{ id: "SIM-x", status, timestamp: TS, recipient_id: "573001234567", ...extra }] });

  it("avanza con una actualización condicionada a los estados anteriores (nunca retrocede)", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue({ cms_id: testId(41), cms_state: "SENT" });
    const result = await ingest.ingestChange({ field: "messages", value: statusValue("read") }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { cli_id: CLINIC, cms_provider_id: "SIM-x", cms_direction: "OUT" } }));
    expect(prismaMock.tbl_conversation_messages.updateMany).toHaveBeenCalledWith({
      where: { cms_id: testId(41), cli_id: CLINIC, cms_state: { in: ["PENDING", "SENT", "DELIVERED"] } },
      data: { cms_state: "READ" },
    });
    expect(result.statuses).toBe(1);
  });

  it("un 'delivered' que llega después de 'read' no cambia nada", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue({ cms_id: testId(41), cms_state: "READ" });
    await ingest.ingestChange({ field: "messages", value: statusValue("delivered") }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.updateMany).not.toHaveBeenCalled();
  });

  it("'failed' deja FAILED con el error de Meta", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue({ cms_id: testId(41), cms_state: "SENT" });
    await ingest.ingestChange({ field: "messages", value: statusValue("failed", { errors: [{ code: 131047, title: "Re-engagement message", message: "Más de 24 horas" }] }) }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.updateMany).toHaveBeenCalledWith({
      where: { cms_id: testId(41), cli_id: CLINIC, cms_state: { in: ["PENDING", "SENT"] } },
      data: { cms_state: "FAILED", cms_error: "Más de 24 horas" },
    });
  });

  it("un estado de un mensaje que no es de esta clínica no toca nada", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(null);
    await ingest.ingestChange({ field: "messages", value: statusValue("read") }, account, ctx);
    expect(prismaMock.tbl_conversation_messages.updateMany).not.toHaveBeenCalled();
  });
});

describe("descarga de archivos después del commit (ficha 13.6)", () => {
  const item = (extra = {}) => ({ cmsId: testId(50), mediaId: "media-1", type: "IMAGE", fileName: null, caption: "La herida", ...extra });

  it("guarda la foto en FILES_DIR con su tipo por el contenido y la deja en el mensaje", async () => {
    const saved = await ingest.downloadPendingMedia([item()], account, ctx);
    expect(saved).toBe(1);
    const { where, data } = prismaMock.tbl_conversation_messages.updateMany.mock.calls[0][0];
    expect(where).toEqual({ cms_id: testId(50), cli_id: CLINIC, cms_file_key: null });
    expect(data).toEqual(expect.objectContaining({ cms_file_mime: "image/png", cms_file_size: 70, cms_file_name: null }));
    expect(data.cms_file_key.startsWith(`${CLINIC}/`)).toBe(true);
    expect(await storage.fileExists(data.cms_file_key)).toBe(true);
  });

  it("un archivo que no corresponde al tipo (un PDF como foto) no se guarda y el mensaje lo dice", async () => {
    const saved = await ingest.downloadPendingMedia([item({ mediaId: "algo-pdf" })], account, ctx);
    expect(saved).toBe(0);
    expect(prismaMock.tbl_conversation_messages.updateMany).toHaveBeenCalledWith({
      where: { cms_id: testId(50), cli_id: CLINIC, cms_file_key: null },
      data: { cms_text: "La herida\n\nNo se pudo descargar el archivo; míralo en el celular." },
    });
  });

  it("si el proveedor falla, el mensaje dice que se mire en el celular", async () => {
    const failing = { ...account, wac_credentials_enc: encryptSecret(JSON.stringify({ simulate: "error" }), MESSAGING_KEY) };
    const saved = await ingest.downloadPendingMedia([item({ caption: null })], failing, ctx);
    expect(saved).toBe(0);
    expect(prismaMock.tbl_conversation_messages.updateMany.mock.calls[0][0].data).toEqual({ cms_text: "No se pudo descargar el archivo; míralo en el celular." });
  });

  it("un documento conserva su nombre limpio", async () => {
    await ingest.downloadPendingMedia([item({ mediaId: "lab-pdf", type: "DOCUMENT", fileName: "../Exámen <final>.pdf" })], account, ctx);
    expect(prismaMock.tbl_conversation_messages.updateMany.mock.calls[0][0].data).toEqual(expect.objectContaining({ cms_file_mime: "application/pdf", cms_file_name: "Exámen final.pdf" }));
  });
});
