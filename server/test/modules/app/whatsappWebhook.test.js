// Webhook de WhatsApp (ADR-0023, decisión 5; ficha 13.7) con la app real (app.js: cuerpo crudo solo en
// esta ruta) y Prisma simulado: la firma X-Hub-Signature-256 se verifica antes de leer el cuerpo, la
// verificación GET responde el hub.challenge, un número desconocido se descarta con 200 y un evento de
// seguridad, y un número conocido guarda el mensaje en el alcance de su clínica.
import crypto from "node:crypto";
import { jest } from "@jest/globals";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { createApp } = await import("../../../app.js");
const { verifySignature, verifySubscription } = await import("../../../src/modules/app/whatsappWebhook/whatsappWebhook.service.js");

const SECRET = process.env.WHATSAPP_APP_SECRET;
const TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;
const CLINIC = testId(900);
const sign = (raw, secret = SECRET) => `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
const payload = (phoneNumberId) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: { display_phone_number: "573001110000", phone_number_id: phoneNumberId },
            contacts: [{ profile: { name: "Laura" }, wa_id: "573001234567" }],
            messages: [{ from: "573001234567", id: "wamid.HOOK1", timestamp: "1798210800", type: "text", text: { body: "Hola" } }],
          },
        },
      ],
    },
  ],
});

let server;
let baseUrl;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/app/whatsappWebhook`;
});

afterAll(() => {
  server.closeAllConnections?.();
  return new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_whatsapp_accounts.findUnique.mockResolvedValue(null);
  prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(null);
  prismaMock.tbl_conversation_messages.create.mockResolvedValue({});
  prismaMock.tbl_conversations.findFirst.mockResolvedValue(null);
  prismaMock.tbl_conversations.create.mockImplementation(({ data }) => Promise.resolve(data));
  prismaMock.tbl_owners.findMany.mockResolvedValue([]);
});

const post = (raw, headers = {}) => fetch(baseUrl, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: raw });

describe("firma X-Hub-Signature-256", () => {
  const raw = Buffer.from('{"entry":[]}');

  it("válida con el secreto de la app; inválida con otro secreto, otro cuerpo, sin prefijo o sin secreto configurado", () => {
    expect(verifySignature(raw, sign(raw))).toBe(true);
    expect(verifySignature(raw, sign(raw, "otro-secreto"))).toBe(false);
    expect(verifySignature(Buffer.from('{"entry":[1]}'), sign(raw))).toBe(false);
    expect(verifySignature(raw, sign(raw).replace("sha256=", ""))).toBe(false);
    expect(verifySignature(raw, undefined)).toBe(false);
    expect(verifySignature(raw, sign(raw), "")).toBe(false);
  });

  it("sin firma o con una inválida responde 401 y no lee ni escribe nada", async () => {
    const body = Buffer.from(JSON.stringify(payload(`SIM-${CLINIC}`)));
    expect((await post(body)).status).toBe(401);
    expect((await post(body, { "X-Hub-Signature-256": `sha256=${"0".repeat(64)}` })).status).toBe(401);
    expect((await post(body, { "X-Hub-Signature-256": sign(body, "otro-secreto") })).status).toBe(401);
    expect(prismaMock.tbl_whatsapp_accounts.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.tbl_audit_log.createMany).not.toHaveBeenCalled();
  });

  it("firmado pero sin JSON válido responde 400", async () => {
    const body = Buffer.from("{no es json");
    expect((await post(body, { "X-Hub-Signature-256": sign(body) })).status).toBe(400);
  });
});

describe("verificación de la suscripción (GET)", () => {
  it("responde el hub.challenge en texto plano con el token correcto", async () => {
    const res = await fetch(`${baseUrl}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(TOKEN)}&hub.challenge=1158201444`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toBe("1158201444");
  });

  it("con otro token u otro modo responde 403", async () => {
    expect((await fetch(`${baseUrl}?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=1`)).status).toBe(403);
    expect((await fetch(`${baseUrl}?hub.mode=unsubscribe&hub.verify_token=${encodeURIComponent(TOKEN)}&hub.challenge=1`)).status).toBe(403);
    expect(verifySubscription({ mode: "subscribe", token: TOKEN, challenge: "1" }, "")).toBeNull();
  });
});

describe("entregas firmadas", () => {
  it("un número desconocido se descarta con 200 y deja un evento de seguridad", async () => {
    const body = Buffer.from(JSON.stringify(payload("123456789")));
    const res = await post(body, { "X-Hub-Signature-256": sign(body) });
    expect(res.status).toBe(200);
    expect(prismaMock.tbl_whatsapp_accounts.findUnique).toHaveBeenCalledWith({ where: { wac_phone_number_id: "123456789" } });
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
    const event = prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data[0];
    expect(event).toEqual(expect.objectContaining({ aud_entity: "CUENTA_WHATSAPP", aud_operation: "WEBHOOK_DESCARTADO", aud_record_id: "123456789", aud_new_value: "número desconocido" }));
  });

  it("una cuenta desconectada también se descarta", async () => {
    prismaMock.tbl_whatsapp_accounts.findUnique.mockResolvedValue({ wac_id: testId(30), cli_id: CLINIC, wac_state: "DISCONNECTED", wac_provider: "SIMULATED" });
    const body = Buffer.from(JSON.stringify(payload(`SIM-${CLINIC}`)));
    expect((await post(body, { "X-Hub-Signature-256": sign(body) })).status).toBe(200);
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
  });

  it("un número conocido guarda el mensaje en su clínica y responde 200", async () => {
    prismaMock.tbl_whatsapp_accounts.findUnique.mockResolvedValue({ wac_id: testId(30), cli_id: CLINIC, wac_state: "ACTIVE", wac_provider: "SIMULATED", wac_phone_number_id: `SIM-${CLINIC}` });
    const body = Buffer.from(JSON.stringify(payload(`SIM-${CLINIC}`)));
    const res = await post(body, { "X-Hub-Signature-256": sign(body) });
    expect(res.status).toBe(200);
    expect(prismaMock.tbl_conversation_messages.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ cli_id: CLINIC, cms_provider_id: "wamid.HOOK1", cms_direction: "IN" }));
    expect(prismaMock.tbl_conversations.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ cli_id: CLINIC, cnv_contact: "+573001234567" }));
  });
});
