// Bandeja de WhatsApp (ADR-0023; fichas 13.4, 13.8 a 13.10): cuenta simulada, respuesta solo con la
// ventana abierta y la cuenta activa, envío después del commit con sus fallas, reintento, plantilla con
// propietario y consentimiento, ligar, asignar, cerrar y reabrir, y la simulación de un mensaje entrante.
import crypto from "node:crypto";
import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

process.env.MESSAGING_SECRETS_KEY = crypto.randomBytes(32).toString("base64");
const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/conversations/conversations.service.js");
const { decryptSecret, encryptSecret, MESSAGING_KEY } = await import("../../../../src/common/utils/secrets.utils.js");

const CLINIC = testId(900);
const USER = testId(1);
const CNV = testId(20);
const CMS = testId(21);
const OWNER = testId(10);
const PET = testId(11);
const KEY = "0d6f4a3e-5b1c-4d2e-8f90-1a2b3c4d5e6f";
const ctx = { useId: USER, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const accountRow = (extra = {}) => ({ wac_id: testId(30), cli_id: CLINIC, wac_provider: "SIMULATED", wac_display_phone: "+573001110000", wac_phone_number_id: `SIM-${CLINIC}`, wac_state: "ACTIVE", wac_credentials_enc: null, ...extra });
const recent = () => new Date(Date.now() - 60 * 60 * 1000);
const old = () => new Date(Date.now() - 30 * 60 * 60 * 1000);
const conversation = (extra = {}) => ({
  cnv_id: CNV,
  cnv_contact: "+573001234567",
  cnv_contact_name: "Laura",
  own_id: OWNER,
  pet_id: null,
  use_id_assigned: null,
  cnv_state: "OPEN",
  cnv_last_inbound_at: recent(),
  cnv_last_message_at: recent(),
  cnv_last_preview: "Hola",
  cnv_unread: 2,
  tbl_owners: { own_name: "Laura Gómez" },
  tbl_pets: null,
  assigned_user: null,
  ...extra,
});
const auditRows = () => prismaMock.tbl_audit_log.createMany.mock.calls.flatMap((call) => call[0].data);
const credentials = (value) => encryptSecret(JSON.stringify(value), MESSAGING_KEY);

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow());
  prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversation());
  prismaMock.tbl_conversations.update.mockResolvedValue({});
  prismaMock.tbl_conversations.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.tbl_conversation_messages.findUnique.mockResolvedValue(null);
  prismaMock.tbl_conversation_messages.create.mockResolvedValue({});
  prismaMock.tbl_conversation_messages.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.tbl_conversation_messages.findMany.mockResolvedValue([]);
  prismaMock.tbl_clinics.findFirst.mockResolvedValue({ cli_name: "Clínica Norte" });
  prismaMock.tbl_data_consents.findFirst.mockResolvedValue({ dco_channel_email: false, dco_channel_whatsapp: true, dco_revoked_at: null });
});

describe("cuenta de WhatsApp (ficha 13.4)", () => {
  it("conecta el simulado con SIM-<cli_id>, cifra las credenciales de prueba y deja la bitácora sin su valor", async () => {
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(null);
    const result = await service.connectAccount({ displayPhone: "3001110000", credentials: { simulate: "reject" }, ctx });
    const data = prismaMock.tbl_whatsapp_accounts.create.mock.calls[0][0].data;
    expect(data).toEqual(expect.objectContaining({ cli_id: CLINIC, wac_provider: "SIMULATED", wac_display_phone: "+573001110000", wac_phone_number_id: `SIM-${CLINIC}`, wac_state: "ACTIVE" }));
    expect(JSON.parse(decryptSecret(data.wac_credentials_enc, MESSAGING_KEY))).toEqual({ simulate: "reject" });
    expect(JSON.stringify(result)).not.toContain("reject");
    const rows = auditRows();
    expect(rows.every((row) => row.aud_entity === "CUENTA_WHATSAPP" && row.aud_operation === "CREAR")).toBe(true);
    expect(rows.find((row) => row.aud_field === "credenciales").aud_new_value).toBe("cambiadas");
  });

  it("con un número ya conectado responde 409", async () => {
    await expect(service.connectAccount({ displayPhone: "3001110000", ctx })).rejects.toMatchObject({ statusCode: 409, message: "La clínica ya tiene un número de WhatsApp conectado." });
  });

  it("desconectar deja DISCONNECTED con bitácora; sin número conectado, 409", async () => {
    await service.disconnectAccount(ctx);
    expect(prismaMock.tbl_whatsapp_accounts.update).toHaveBeenCalledWith({ where: { wac_id: testId(30) }, data: { wac_state: "DISCONNECTED", wac_update_by: USER } });
    expect(auditRows()[0]).toEqual(expect.objectContaining({ aud_entity: "CUENTA_WHATSAPP", aud_field: "wac_state", aud_new_value: "DISCONNECTED" }));
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow({ wac_state: "DISCONNECTED" }));
    await expect(service.disconnectAccount(ctx)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("get_account nunca devuelve las credenciales", async () => {
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow({ wac_credentials_enc: credentials({ token: "secreto" }) }));
    const account = await service.getAccount(ctx);
    expect(account).toEqual(expect.objectContaining({ connected: true, simulated: true, hasCredentials: true, displayPhone: "+573001110000" }));
    expect(JSON.stringify(account)).not.toContain("secreto");
  });
});

describe("contestar (ficha 13.9)", () => {
  const send = (text = "Sí, hasta las 6.") => service.sendMessage({ cnvId: CNV, text, ctx, idempotencyKey: KEY });

  it("con la ventana cerrada responde 409 y no crea el mensaje", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversation({ cnv_last_inbound_at: old() }));
    await expect(send()).rejects.toMatchObject({ statusCode: 409, message: "Pasaron más de 24 horas desde el último mensaje del propietario: usa la plantilla para retomar la conversación." });
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
  });

  it("sin número conectado responde 409", async () => {
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(null);
    await expect(send()).rejects.toMatchObject({ statusCode: 409, message: "La clínica no tiene WhatsApp conectado: conéctalo en Datos de la clínica." });
  });

  it("una conversación de otra clínica responde 404", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(null);
    await expect(send()).rejects.toMatchObject({ statusCode: 404, message: "No se encontró la conversación." });
  });

  it("aceptado: crea PENDING con autor y clave, y después del commit queda con el id de WhatsApp (el simulado: DELIVERED)", async () => {
    const result = await send();
    const created = prismaMock.tbl_conversation_messages.create.mock.calls[0][0].data;
    expect(created).toEqual(
      expect.objectContaining({ cli_id: CLINIC, cnv_id: CNV, cms_direction: "OUT", cms_type: "TEXT", cms_state: "PENDING", use_id_author: USER, cms_idempotency_key: KEY, cms_text: "Sí, hasta las 6." })
    );
    expect(prismaMock.tbl_conversation_messages.updateMany).toHaveBeenCalledWith({
      where: { cms_id: created.cms_id, cli_id: CLINIC, cms_state: "PENDING" },
      data: { cms_state: "DELIVERED", cms_provider_id: `SIM-${created.cms_id}`, cms_error: null },
    });
    expect(result).toEqual({ message: "Mensaje enviado.", cmsId: created.cms_id, state: "DELIVERED", error: null });
    expect(prismaMock.tbl_conversations.update.mock.calls[0][0].data).toEqual(expect.objectContaining({ cnv_last_preview: "Sí, hasta las 6." }));
  });

  it("rechazado por el proveedor: FAILED con el error", async () => {
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow({ wac_credentials_enc: credentials({ simulate: "reject" }) }));
    const result = await send();
    expect(result.state).toBe("FAILED");
    expect(result.error).toContain("Rechazo simulado");
    expect(prismaMock.tbl_conversation_messages.updateMany.mock.calls[0][0].data).toEqual({ cms_state: "FAILED", cms_error: result.error });
  });

  it("servicio caído: FAILED con el error, para reintentar", async () => {
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow({ wac_credentials_enc: credentials({ simulate: "error" }) }));
    const result = await send();
    expect(result).toEqual(expect.objectContaining({ state: "FAILED", message: expect.stringContaining("El mensaje no se envió") }));
    expect(result.error).toContain("no respondió");
  });

  it("la misma clave y el mismo texto devuelven el mismo mensaje sin enviar de nuevo", async () => {
    const { payloadHash } = await import("../../../../src/common/services/idempotency.service.js");
    prismaMock.tbl_conversation_messages.findUnique.mockResolvedValue({
      cms_id: CMS,
      cms_state: "SENT",
      cms_error: null,
      use_id_author: USER,
      cms_idempotency_hash: payloadHash({ cnvId: CNV, text: "Sí, hasta las 6.", kind: "TEXT" }),
    });
    await expect(send()).resolves.toEqual({ message: "Mensaje enviado.", cmsId: CMS, state: "SENT", error: null });
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
  });
});

describe("reintentar", () => {
  const failed = (extra = {}) => ({ cms_id: CMS, cms_direction: "OUT", cms_state: "FAILED", cms_type: "TEXT", cms_text: "Hola", cms_from_phone: false, cnv_id: CNV, ...extra });

  it("vuelve a PENDING condicionado a FAILED y sale de nuevo", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(failed());
    const result = await service.retryMessage({ cmsId: CMS, ctx });
    expect(prismaMock.tbl_conversation_messages.updateMany.mock.calls[0][0]).toEqual({ where: { cms_id: CMS, cli_id: CLINIC, cms_state: "FAILED" }, data: { cms_state: "PENDING", cms_error: null } });
    expect(result).toEqual(expect.objectContaining({ cmsId: CMS, state: "DELIVERED" }));
  });

  it("un recordatorio fallido no se reintenta desde la bandeja (se reenvía desde Recordatorios)", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(failed({ cms_type: "TEMPLATE", rem_id: testId(60) }));
    await expect(service.retryMessage({ cmsId: CMS, ctx })).rejects.toMatchObject({ statusCode: 409, message: "Este mensaje es un recordatorio: reenvíalo desde Recordatorios." });
    expect(prismaMock.tbl_conversation_messages.updateMany).not.toHaveBeenCalled();
  });

  it("algo que no falló responde 409; un mensaje de otra clínica, 404", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(failed({ cms_state: "SENT" }));
    await expect(service.retryMessage({ cmsId: CMS, ctx })).rejects.toMatchObject({ statusCode: 409, message: "Solo se reintenta un mensaje que no se envió." });
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(failed({ cms_direction: "IN", cms_state: "RECEIVED" }));
    await expect(service.retryMessage({ cmsId: CMS, ctx })).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(null);
    await expect(service.retryMessage({ cmsId: CMS, ctx })).rejects.toMatchObject({ statusCode: 404, message: "No se encontró el mensaje." });
  });

  it("un texto libre con la ventana ya cerrada no se reintenta", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(failed());
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversation({ cnv_last_inbound_at: old() }));
    await expect(service.retryMessage({ cmsId: CMS, ctx })).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("plantilla 'Retomar la conversación'", () => {
  const sendTemplate = () => service.sendResumeTemplate({ cnvId: CNV, ctx, idempotencyKey: KEY });

  it("sin propietario ligado responde 409", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversation({ own_id: null, tbl_owners: null }));
    await expect(sendTemplate()).rejects.toMatchObject({ statusCode: 409, message: "Liga la conversación a un propietario para enviarle la plantilla." });
  });

  it.each([
    ["sin consentimiento", null],
    ["WhatsApp no autorizado", { dco_channel_email: true, dco_channel_whatsapp: false, dco_revoked_at: null }],
    ["consentimiento revocado", { dco_channel_email: true, dco_channel_whatsapp: true, dco_revoked_at: new Date() }],
  ])("%s responde 409", async (_name, consent) => {
    prismaMock.tbl_data_consents.findFirst.mockResolvedValue(consent);
    await expect(sendTemplate()).rejects.toMatchObject({ statusCode: 409, message: "El propietario no autorizó WhatsApp en su consentimiento de datos." });
  });

  it("con la ventana cerrada sale como TEMPLATE con el primer nombre y la clínica", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(conversation({ cnv_last_inbound_at: old() }));
    const result = await sendTemplate();
    const created = prismaMock.tbl_conversation_messages.create.mock.calls[0][0].data;
    expect(created).toEqual(
      expect.objectContaining({ cms_type: "TEMPLATE", cms_text: "Hola Laura, te escribimos de Clínica Norte sobre tu mensaje. Responde este mensaje para seguir hablando." })
    );
    expect(result.state).toBe("DELIVERED");
  });
});

describe("gestión (ficha 13.10)", () => {
  it("ligar con una mascota de otro propietario responde 400", async () => {
    prismaMock.tbl_owners.findFirst.mockResolvedValue({ own_id: OWNER });
    prismaMock.tbl_pets.findFirst.mockResolvedValue({ own_id: testId(99) });
    await expect(service.linkConversation({ cnvId: CNV, ownId: OWNER, petId: PET, ctx })).rejects.toMatchObject({ statusCode: 400, message: "La mascota no es del propietario ligado." });
    expect(prismaMock.tbl_conversations.update).not.toHaveBeenCalled();
  });

  it("ligar un propietario de otra clínica responde 400", async () => {
    prismaMock.tbl_owners.findFirst.mockResolvedValue(null);
    await expect(service.linkConversation({ cnvId: CNV, ownId: OWNER, ctx })).rejects.toMatchObject({ statusCode: 400, message: "El propietario no existe." });
  });

  it("sin mascota elegida, la única activa del propietario queda ligada; bitácora CONVERSACION", async () => {
    prismaMock.tbl_conversations.findFirst.mockResolvedValue({ cnv_id: CNV, own_id: null, pet_id: null });
    prismaMock.tbl_owners.findFirst.mockResolvedValue({ own_id: OWNER });
    prismaMock.tbl_pets.findMany.mockResolvedValue([{ pet_id: PET }]);
    await expect(service.linkConversation({ cnvId: CNV, ownId: OWNER, ctx })).resolves.toEqual(expect.objectContaining({ ownId: OWNER, petId: PET }));
    expect(prismaMock.tbl_conversations.update).toHaveBeenCalledWith({ where: { cnv_id: CNV, cli_id: CLINIC }, data: { own_id: OWNER, pet_id: PET, cnv_update_by: USER } });
    expect(auditRows().map((row) => [row.aud_entity, row.aud_field, row.aud_new_value])).toEqual([
      ["CONVERSACION", "own_id", OWNER],
      ["CONVERSACION", "pet_id", PET],
    ]);
  });

  it("asignar a un usuario de otra clínica o inactivo responde 400", async () => {
    prismaMock.tbl_users.findFirst.mockResolvedValue(null);
    await expect(service.assignConversation({ cnvId: CNV, useId: testId(77), ctx })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("cerrar una cerrada o reabrir una abierta responde 409; si cambia, bitácora", async () => {
    await service.closeConversation({ cnvId: CNV, ctx });
    expect(prismaMock.tbl_conversations.updateMany).toHaveBeenCalledWith({ where: { cnv_id: CNV, cli_id: CLINIC, cnv_state: "OPEN" }, data: { cnv_state: "CLOSED", cnv_update_by: USER } });
    expect(auditRows()[0]).toEqual(expect.objectContaining({ aud_entity: "CONVERSACION", aud_operation: "CERRAR" }));
    prismaMock.tbl_conversations.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.closeConversation({ cnvId: CNV, ctx })).rejects.toMatchObject({ statusCode: 409, message: "La conversación ya está cerrada." });
    await expect(service.reopenConversation({ cnvId: CNV, ctx })).rejects.toMatchObject({ statusCode: 409, message: "La conversación ya está abierta." });
  });
});

describe("lectura (ficha 13.8)", () => {
  it("abrir la conversación la marca leída y dice la ventana y si se puede enviar la plantilla", async () => {
    prismaMock.tbl_conversation_messages.findMany.mockResolvedValue([
      { cms_id: testId(52), cms_direction: "OUT", cms_type: "TEXT", cms_text: "B", cms_state: "SENT", cms_at: new Date(), use_id_author: USER, author_user: { use_name: "Ana", use_lastname: "Ruiz" }, cms_from_phone: false },
      { cms_id: testId(51), cms_direction: "IN", cms_type: "IMAGE", cms_text: null, cms_state: "RECEIVED", cms_at: new Date(), cms_file_key: "k", cms_file_mime: "image/png", cms_file_size: 70, cms_from_phone: false },
    ]);
    const result = await service.getConversation(CNV, ctx);
    expect(prismaMock.tbl_conversations.updateMany).toHaveBeenCalledWith({ where: { cnv_id: CNV, cli_id: CLINIC }, data: { cnv_unread: 0 } });
    expect(result).toEqual(expect.objectContaining({ cnvId: CNV, unread: 0, windowOpen: true, resumeTemplate: { allowed: true, reason: null }, ownerName: "Laura Gómez" }));
    expect(result.messages.map((m) => m.cmsId)).toEqual([testId(51), testId(52)]);
    expect(result.messages[0].file).toEqual({ mime: "image/png", name: undefined, size: 70 });
    expect(result.messages[1].authorName).toBe("Ana Ruiz");
  });

  it("el listado filtra por pestaña y búsqueda dentro de la clínica y cuenta cada pestaña", async () => {
    prismaMock.tbl_conversations.findMany.mockResolvedValue([conversation()]);
    prismaMock.tbl_conversations.count.mockResolvedValue(1);
    const result = await service.paginationConversations({ tab: "mine", search: "300 123" }, ctx);
    const where = prismaMock.tbl_conversations.findMany.mock.calls[0][0].where;
    expect(where.AND[0]).toEqual({ cli_id: CLINIC });
    expect(where.AND[1]).toEqual({ use_id_assigned: USER });
    expect(where.AND[2].OR).toEqual(expect.arrayContaining([{ cnv_contact: { contains: "300123" } }]));
    expect(result.counts).toEqual({ open: 1, unread: 1, unidentified: 1, mine: 1, closed: 1 });
    expect(result.results[0]).toEqual(expect.objectContaining({ cnvId: CNV, windowOpen: true }));
  });

  it("buscar la conversación de una mascota de otra clínica responde 404", async () => {
    prismaMock.tbl_pets.findFirst.mockResolvedValue(null);
    await expect(service.findConversation({ petId: PET }, ctx)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("sin conversación de la mascota, devuelve la de su propietario", async () => {
    prismaMock.tbl_pets.findFirst.mockResolvedValue({ own_id: OWNER });
    prismaMock.tbl_conversations.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ cnv_id: CNV });
    await expect(service.findConversation({ petId: PET }, ctx)).resolves.toEqual({ cnvId: CNV });
  });
});

describe("simular un mensaje del propietario", () => {
  const simulate = () => service.simulateInbound({ from: "3001234567", name: "Laura", text: "Hola" }, ctx);

  it("en producción responde 409", async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await expect(simulate()).rejects.toMatchObject({ statusCode: 409, message: "Solo se pueden simular mensajes con el proveedor simulado." });
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  it("sin la cuenta simulada activa responde 409", async () => {
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow({ wac_provider: "META" }));
    await expect(simulate()).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(accountRow({ wac_state: "DISCONNECTED" }));
    await expect(simulate()).rejects.toMatchObject({ statusCode: 409 });
  });

  it("pasa por la misma recepción del webhook con un id SIMIN-", async () => {
    prismaMock.tbl_conversation_messages.findFirst.mockResolvedValue(null);
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(null);
    prismaMock.tbl_conversations.create.mockImplementation(({ data }) => Promise.resolve(data));
    prismaMock.tbl_owners.findMany.mockResolvedValue([]);
    const result = await simulate();
    const message = prismaMock.tbl_conversation_messages.create.mock.calls[0][0].data;
    expect(message.cms_provider_id).toMatch(/^SIMIN-/);
    expect(message).toEqual(expect.objectContaining({ cms_direction: "IN", cms_text: "Hola" }));
    expect(prismaMock.tbl_conversations.create.mock.calls[0][0].data.cnv_contact).toBe("+573001234567");
    expect(result.cnvId).toBe(prismaMock.tbl_conversations.create.mock.calls[0][0].data.cnv_id);
  });
});
