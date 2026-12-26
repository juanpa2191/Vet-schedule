// Bandeja de WhatsApp de la clínica (ADR-0023; fichas 13.4 y 13.8 a 13.10): cuenta de WhatsApp con el
// proveedor simulado, listado y conversación, respuesta después del commit, plantilla "Retomar la
// conversación", ligar, asignar, cerrar y reabrir, y la simulación de un mensaje entrante.
//
// Alcance de clínica en todo (cli_id de la sesión): una conversación, un mensaje, un propietario, una
// mascota o un usuario de otra clínica responde 404 o 400 sin revelar nada. El destino de una respuesta
// es siempre el número de la conversación, nunca uno que venga en la petición.
import { randomUUID } from "node:crypto";
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { filtersWhere, paginate } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { normalizeMobile } from "../../../common/utils/phone.utils.js";
import { encryptSecret, MESSAGING_KEY } from "../../../common/utils/secrets.utils.js";
import { latestConsent } from "../reminders/reminders.service.js";
import { ingestChange, singleActivePetId, toProviderAccount } from "./conversationsIngest.service.js";
import { SIMULATED } from "./simulatedWhatsapp.js";
import { whatsappProviderFor, whatsappProviderOptions } from "./whatsappProviders.js";
import {
  acceptedState,
  ACCOUNT_STATES,
  CONVERSATION_STATES,
  DIRECTIONS,
  e164ToWaId,
  firstName,
  isWindowOpen,
  MESSAGE_STATES,
  MESSAGE_TYPES,
  MESSAGES,
  MESSAGES_PER_CONVERSATION,
  previewOf,
  RESUME_TEMPLATE_NAME,
  resumeTemplateText,
  shortError,
  simulatedPhoneNumberId,
  windowEndsAt,
} from "./conversationsTerms.js";

const isProduction = () => process.env.NODE_ENV === "production";

// ---------------------------------------------------------------------------------------------
// Cuenta de WhatsApp de la clínica (ficha 13.4, decisión 8).
// ---------------------------------------------------------------------------------------------

const loadAccount = (client, ctx) => client.tbl_whatsapp_accounts.findFirst({ where: { cli_id: ctx.cliId } });

const accountDto = (row) => ({
  connected: row?.wac_state === ACCOUNT_STATES.ACTIVE,
  state: row?.wac_state ?? ACCOUNT_STATES.DISCONNECTED,
  provider: row?.wac_provider ?? null,
  simulated: row?.wac_provider === SIMULATED,
  displayPhone: row?.wac_display_phone ?? null,
  coexistence: Boolean(row?.wac_coexistence),
  connectedAt: row?.wac_connected_at ?? null,
  hasCredentials: Boolean(row?.wac_credentials_enc),
});

/** Cuenta de la clínica, sin credenciales (nunca vuelven a la pantalla). */
export const getAccount = async (ctx) => ({
  ...accountDto(await loadAccount(prisma, ctx)),
  providers: whatsappProviderOptions(),
  simulationAllowed: !isProduction(),
});

/** Cuenta ACTIVE de la clínica o 409 (una clínica sin número conectado no recibe ni envía). */
const activeAccount = async (client, ctx) => {
  const row = await loadAccount(client, ctx);
  if (row?.wac_state !== ACCOUNT_STATES.ACTIVE) throw httpError(409, MESSAGES.noAccount);
  return row;
};

const parseCredentials = (credentials) => {
  if (credentials === undefined || credentials === null || credentials === "") return null;
  try {
    const value = typeof credentials === "string" ? JSON.parse(credentials) : credentials;
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("no es un objeto");
    return JSON.stringify(value);
  } catch {
    throw httpError(400, 'Las credenciales van en formato JSON, por ejemplo {"simulate": "reject"}.');
  }
};

/**
 * Conecta el número de la clínica. En esta fase solo con el proveedor simulado: wac_phone_number_id =
 * SIM-<cli_id>. Bajo el bloqueo de la CLINICA: una sola cuenta por clínica; si ya hay una conectada, 409.
 */
export const connectAccount = ({ displayPhone, credentials, ctx }) => {
  const phone = normalizeMobile(displayPhone);
  const plainCredentials = parseCredentials(credentials);
  return withLockedTransaction({ CLINICA: ctx.cliId }, async (tx) => {
    const row = await loadAccount(tx, ctx);
    if (row && row.wac_state !== ACCOUNT_STATES.DISCONNECTED) throw httpError(409, MESSAGES.alreadyConnected);
    const data = {
      wac_provider: SIMULATED,
      wac_display_phone: phone,
      wac_phone_number_id: simulatedPhoneNumberId(ctx.cliId),
      wac_waba_id: null,
      wac_credentials_enc: plainCredentials ? encryptSecret(plainCredentials, MESSAGING_KEY) : null,
      wac_coexistence: false,
      wac_state: ACCOUNT_STATES.ACTIVE,
      wac_connected_at: new Date(),
      wac_update_by: ctx.useId,
    };
    const wacId = row?.wac_id ?? newId();
    if (row) await tx.tbl_whatsapp_accounts.update({ where: { wac_id: wacId }, data });
    else await tx.tbl_whatsapp_accounts.create({ data: { wac_id: wacId, cli_id: ctx.cliId, ...data, wac_create_by: ctx.useId } });
    const changes = [
      { field: "wac_state", oldValue: row?.wac_state ?? null, newValue: ACCOUNT_STATES.ACTIVE },
      { field: "wac_provider", oldValue: row?.wac_provider ?? null, newValue: SIMULATED },
      { field: "wac_display_phone", oldValue: row?.wac_display_phone ?? null, newValue: phone },
    ].filter((change) => change.oldValue !== change.newValue);
    if (plainCredentials || row?.wac_credentials_enc) changes.push({ field: "credenciales", oldValue: null, newValue: "cambiadas" });
    await writeAudit(tx, { entity: AUDIT_ENTITIES.WHATSAPP_ACCOUNT, recordId: wacId, operation: row ? AUDIT_OPERATIONS.UPDATE : AUDIT_OPERATIONS.CREATE, ctx, changes });
    return { message: "WhatsApp conectado.", account: accountDto({ ...row, ...data }) };
  });
};

/** Desconecta: deja de recibir y de enviar; las conversaciones se conservan. */
export const disconnectAccount = (ctx) =>
  withLockedTransaction(
    { CLINICA: ctx.cliId },
    async (tx) => {
      const row = await loadAccount(tx, ctx);
      if (!row || row.wac_state === ACCOUNT_STATES.DISCONNECTED) throw httpError(409, MESSAGES.noAccount);
      await tx.tbl_whatsapp_accounts.update({ where: { wac_id: row.wac_id }, data: { wac_state: ACCOUNT_STATES.DISCONNECTED, wac_update_by: ctx.useId } });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.WHATSAPP_ACCOUNT,
        recordId: row.wac_id,
        operation: AUDIT_OPERATIONS.UPDATE,
        ctx,
        changes: [{ field: "wac_state", oldValue: row.wac_state, newValue: ACCOUNT_STATES.DISCONNECTED }],
      });
      return { message: "WhatsApp desconectado. Las conversaciones se conservan." };
    },
    { idempotent: true }
  );

// ---------------------------------------------------------------------------------------------
// Listado, conversación, no leídos y búsqueda desde las fichas (ficha 13.8).
// ---------------------------------------------------------------------------------------------

const CONVERSATION_SELECT = Object.freeze({
  cnv_id: true,
  cnv_contact: true,
  cnv_contact_name: true,
  own_id: true,
  pet_id: true,
  use_id_assigned: true,
  cnv_state: true,
  cnv_last_inbound_at: true,
  cnv_last_message_at: true,
  cnv_last_preview: true,
  cnv_unread: true,
  tbl_owners: { select: { own_name: true } },
  tbl_pets: { select: { pet_name: true } },
  assigned_user: USER_NAME_SELECT,
});

const conversationDto = (row, now = new Date()) => ({
  cnvId: row.cnv_id,
  contact: row.cnv_contact,
  contactName: row.cnv_contact_name,
  ownId: row.own_id,
  ownerName: row.tbl_owners?.own_name ?? null,
  petId: row.pet_id,
  petName: row.tbl_pets?.pet_name ?? null,
  assignedUseId: row.use_id_assigned,
  assignedName: userFullName(row.assigned_user),
  state: row.cnv_state,
  lastInboundAt: row.cnv_last_inbound_at,
  lastMessageAt: row.cnv_last_message_at,
  lastPreview: row.cnv_last_preview,
  unread: row.cnv_unread,
  windowOpen: isWindowOpen(row.cnv_last_inbound_at, now),
});

const TAB_FILTERS = Object.freeze({
  open: () => ({ cnv_state: CONVERSATION_STATES.OPEN }),
  unread: () => ({ cnv_unread: { gt: 0 } }),
  unidentified: () => ({ own_id: null }),
  mine: (ctx) => ({ use_id_assigned: ctx.useId }),
  closed: () => ({ cnv_state: CONVERSATION_STATES.CLOSED }),
});

/** Búsqueda por nombre del contacto, nombre del propietario o número (con o sin +, espacios y guiones). */
const searchFilter = (search) => {
  const text = typeof search === "string" ? search.trim() : "";
  if (!text) return null;
  const digits = text.replace(/[\s().+-]/g, "");
  return {
    OR: [
      { cnv_contact_name: { contains: text } },
      { tbl_owners: { is: { own_name: { contains: text } } } },
      ...(/^\d{3,}$/.test(digits) ? [{ cnv_contact: { contains: digits } }] : []),
    ],
  };
};

/** Listado con pestañas y búsqueda, el más reciente primero; `counts` da el número de cada pestaña. */
export const paginationConversations = async ({ tab, search, first, rows, page, limit }, ctx) => {
  const base = { cli_id: ctx.cliId };
  const searchWhere = searchFilter(search);
  const where = filtersWhere(base, [tab ? TAB_FILTERS[tab](ctx) : null, searchWhere]);
  const [result, ...tabCounts] = await Promise.all([
    paginate(prisma.tbl_conversations, { where, select: CONVERSATION_SELECT, orderBy: [{ cnv_last_message_at: "desc" }, { cnv_id: "desc" }] }, { first, rows, page, limit }),
    ...Object.keys(TAB_FILTERS).map((name) => prisma.tbl_conversations.count({ where: filtersWhere(base, [TAB_FILTERS[name](ctx), searchWhere]) })),
  ]);
  const now = new Date();
  return {
    ...result,
    results: result.results.map((row) => conversationDto(row, now)),
    counts: Object.fromEntries(Object.keys(TAB_FILTERS).map((name, index) => [name, tabCounts[index]])),
  };
};

const MESSAGE_SELECT = Object.freeze({
  cms_id: true,
  cms_direction: true,
  cms_type: true,
  cms_text: true,
  cms_file_key: true,
  cms_file_mime: true,
  cms_file_name: true,
  cms_file_size: true,
  cms_state: true,
  cms_error: true,
  cms_from_phone: true,
  cms_at: true,
  use_id_author: true,
  rem_id: true,
  author_user: USER_NAME_SELECT,
});

const messageDto = (row) => ({
  cmsId: row.cms_id,
  direction: row.cms_direction,
  type: row.cms_type,
  text: row.cms_text,
  state: row.cms_state,
  error: row.cms_error,
  fromPhone: Boolean(row.cms_from_phone),
  at: row.cms_at,
  authorUseId: row.use_id_author,
  authorName: userFullName(row.author_user),
  remId: row.rem_id,
  file: row.cms_file_key ? { mime: row.cms_file_mime, name: row.cms_file_name, size: row.cms_file_size } : null,
});

const loadConversation = async (client, cnvId, ctx, select = CONVERSATION_SELECT) => {
  const row = await client.tbl_conversations.findFirst({ where: { cnv_id: cnvId, cli_id: ctx.cliId }, select });
  if (!row) throw notFound(MESSAGES.conversationNotFound);
  return row;
};

/** ¿Se puede enviar la plantilla? Propietario ligado y WhatsApp autorizado en el consentimiento vigente. */
const templateProblem = async (ownId) => {
  if (!ownId) return MESSAGES.templateNoOwner;
  const consent = await latestConsent(ownId);
  if (!consent || consent.revokedAt || !consent.whatsapp) return MESSAGES.templateNoConsent;
  return null;
};

/**
 * La conversación con su propietario, mascota, asignado, ventana de 24 horas y los últimos 200 mensajes
 * (del más viejo al más nuevo). Abrirla la marca como leída.
 */
export const getConversation = async (cnvId, ctx) => {
  const row = await loadConversation(prisma, cnvId, ctx);
  const [messages, problem] = await Promise.all([
    prisma.tbl_conversation_messages.findMany({
      where: { cli_id: ctx.cliId, cnv_id: cnvId },
      select: MESSAGE_SELECT,
      orderBy: [{ cms_at: "desc" }, { cms_id: "desc" }],
      take: MESSAGES_PER_CONVERSATION,
    }),
    templateProblem(row.own_id),
  ]);
  if (row.cnv_unread > 0) await prisma.tbl_conversations.updateMany({ where: { cnv_id: cnvId, cli_id: ctx.cliId }, data: { cnv_unread: 0 } });
  return {
    ...conversationDto({ ...row, cnv_unread: 0 }),
    windowEndsAt: windowEndsAt(row.cnv_last_inbound_at),
    resumeTemplate: { allowed: !problem, reason: problem },
    messages: messages.reverse().map(messageDto),
  };
};

/** Conversaciones con mensajes sin leer, para el contador del menú. */
export const getUnreadCount = async (ctx) => ({ count: await prisma.tbl_conversations.count({ where: { cli_id: ctx.cliId, cnv_unread: { gt: 0 } } }) });

/**
 * Conversación de un propietario o de una mascota (botón "Ver conversación de WhatsApp" de las fichas):
 * la de la mascota o, si no hay, la de su propietario; la más reciente. Un id de otra clínica: 404.
 */
export const findConversation = async ({ ownId, petId }, ctx) => {
  let ownerId = ownId;
  const orderBy = [{ cnv_last_message_at: "desc" }, { cnv_id: "desc" }];
  if (petId) {
    const pet = await prisma.tbl_pets.findFirst({ where: { pet_id: petId, cli_id: ctx.cliId, sta_id: { not: DELETED_STATUS } }, select: { own_id: true } });
    if (!pet) throw notFound("No se encontró la mascota.");
    const byPet = await prisma.tbl_conversations.findFirst({ where: { cli_id: ctx.cliId, pet_id: petId }, select: { cnv_id: true }, orderBy });
    if (byPet) return { cnvId: byPet.cnv_id };
    ownerId = pet.own_id;
  } else {
    const owner = await prisma.tbl_owners.findFirst({ where: { own_id: ownId, cli_id: ctx.cliId, sta_id: { not: DELETED_STATUS } }, select: { own_id: true } });
    if (!owner) throw notFound("No se encontró el propietario.");
  }
  const byOwner = await prisma.tbl_conversations.findFirst({ where: { cli_id: ctx.cliId, own_id: ownerId }, select: { cnv_id: true }, orderBy });
  return { cnvId: byOwner?.cnv_id ?? null };
};

/** Fila del archivo de un mensaje recibido para entregarlo; sin archivo u otra clínica: 404. */
export const getMessageFileRow = async (cmsId, ctx) => {
  const row = await prisma.tbl_conversation_messages.findFirst({
    where: { cms_id: cmsId, cli_id: ctx.cliId, cms_file_key: { not: null } },
    select: { cms_id: true, cms_file_key: true, cms_file_mime: true, cms_file_size: true, cms_file_name: true, cms_type: true },
  });
  if (!row) throw notFound(MESSAGES.messageNotFound);
  return row;
};

/** Usuarios activos de la clínica a los que se puede asignar una conversación. */
export const getAssigneesSelect = async (ctx) => {
  const rows = await prisma.tbl_users.findMany({
    where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS },
    select: { use_id: true, use_name: true, use_lastname: true },
    orderBy: [{ use_name: "asc" }, { use_lastname: "asc" }],
    take: 200,
  });
  return rows.map((row) => ({ value: row.use_id, label: userFullName(row) }));
};

// ---------------------------------------------------------------------------------------------
// Contestar (ficha 13.9, decisiones 6 y 7): el mensaje PENDING se guarda en una transacción con la
// clave de idempotencia; después del commit, en la misma petición, sale al proveedor.
// ---------------------------------------------------------------------------------------------

const outcome = (cmsId, state, error) => ({
  message: state === MESSAGE_STATES.FAILED ? `El mensaje no se envió: ${error}` : "Mensaje enviado.",
  cmsId,
  state,
  error: error ?? null,
});

const IDEMPOTENCY_TARGET = Object.freeze({
  model: "tbl_conversation_messages",
  keyField: "cms_idempotency_key",
  hashField: "cms_idempotency_hash",
  ownerField: "use_id_author",
  replay: (row) => outcome(row.cms_id, row.cms_state, row.cms_error),
});

/** Guarda el resultado del envío solo si el mensaje sigue PENDING. */
const finish = (cmsId, data, ctx) =>
  prisma.tbl_conversation_messages.updateMany({ where: { cms_id: cmsId, cli_id: ctx.cliId, cms_state: MESSAGE_STATES.PENDING }, data });

/**
 * Envía un saliente PENDING al proveedor de la cuenta (después del commit) y guarda SENT con el id de
 * WhatsApp, o FAILED con el error (rechazo o servicio caído: se puede reintentar). Devuelve el estado.
 */
export const dispatchMessage = async ({ cmsId, contact, type, text, template }, account, ctx) => {
  const provider = whatsappProviderFor(account.wac_provider);
  let result;
  try {
    if (!provider) throw new Error("El proveedor de WhatsApp no está disponible.");
    result = await provider.send({ cmsId, to: contact, type, text, template }, toProviderAccount(account));
  } catch (err) {
    const error = shortError(`El servicio de WhatsApp no respondió: ${err.message}`);
    await finish(cmsId, { cms_state: MESSAGE_STATES.FAILED, cms_error: error }, ctx);
    return outcome(cmsId, MESSAGE_STATES.FAILED, error);
  }
  if (result?.status === "ACCEPTED" && result.providerId) {
    const state = acceptedState(result);
    await finish(cmsId, { cms_state: state, cms_provider_id: String(result.providerId).slice(0, 128), cms_error: null }, ctx);
    return outcome(cmsId, state, null);
  }
  const error = shortError(result?.message ?? "WhatsApp rechazó el mensaje.");
  await finish(cmsId, { cms_state: MESSAGE_STATES.FAILED, cms_error: error }, ctx);
  return outcome(cmsId, MESSAGE_STATES.FAILED, error);
};

/** Crea el saliente PENDING y mueve el último mensaje de la conversación (en la transacción). */
const insertOutbound = async (tx, { conversation, type, text, idempotencyData }, ctx) => {
  const cmsId = newId();
  const now = new Date();
  await tx.tbl_conversation_messages.create({
    data: {
      cms_id: cmsId,
      cli_id: ctx.cliId,
      cnv_id: conversation.cnv_id,
      cms_direction: DIRECTIONS.OUT,
      cms_type: type,
      cms_text: text,
      cms_state: MESSAGE_STATES.PENDING,
      use_id_author: ctx.useId,
      cms_at: now,
      ...idempotencyData,
    },
  });
  await tx.tbl_conversations.update({
    where: { cnv_id: conversation.cnv_id, cli_id: ctx.cliId },
    data: { cnv_last_message_at: now, cnv_last_preview: previewOf(text), cnv_update_by: ctx.useId },
  });
  return cmsId;
};

/** Responder con texto libre: ventana de 24 horas abierta y cuenta activa (DOM-34). */
export const sendMessage = ({ cnvId, text, ctx, idempotencyKey }) => {
  const body = String(text ?? "");
  return runIdempotent({
    target: IDEMPOTENCY_TARGET,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { cnvId, text: body, kind: MESSAGE_TYPES.TEXT },
    execute: async (idempotencyData) => {
      const { cmsId, contact, account } = await withTransaction(async (tx) => {
        const conversation = await loadConversation(tx, cnvId, ctx, { cnv_id: true, cnv_contact: true, cnv_last_inbound_at: true });
        const row = await activeAccount(tx, ctx);
        if (!isWindowOpen(conversation.cnv_last_inbound_at)) throw httpError(409, MESSAGES.windowClosed);
        const id = await insertOutbound(tx, { conversation, type: MESSAGE_TYPES.TEXT, text: body, idempotencyData }, ctx);
        return { cmsId: id, contact: conversation.cnv_contact, account: row };
      });
      return dispatchMessage({ cmsId, contact, type: MESSAGE_TYPES.TEXT, text: body }, account, ctx);
    },
  });
};

/**
 * Plantilla de utilidad "Retomar la conversación" (decisión 7): se permite con la ventana cerrada, solo
 * con el propietario ligado y WhatsApp autorizado en su consentimiento vigente (Ley 1581, DOM-34).
 */
export const sendResumeTemplate = ({ cnvId, ctx, idempotencyKey }) =>
  runIdempotent({
    target: IDEMPOTENCY_TARGET,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { cnvId, kind: MESSAGE_TYPES.TEMPLATE, template: RESUME_TEMPLATE_NAME },
    execute: async (idempotencyData) => {
      const prepared = await withTransaction(async (tx) => {
        const conversation = await loadConversation(tx, cnvId, ctx, { cnv_id: true, cnv_contact: true, own_id: true, tbl_owners: { select: { own_name: true } } });
        const row = await activeAccount(tx, ctx);
        const problem = await templateProblem(conversation.own_id);
        if (problem) throw httpError(409, problem);
        const clinic = await tx.tbl_clinics.findFirst({ where: { cli_id: ctx.cliId }, select: { cli_name: true } });
        const ownerName = conversation.tbl_owners?.own_name ?? "";
        const text = resumeTemplateText({ ownerName, clinicName: clinic?.cli_name ?? "la clínica" });
        const cmsId = await insertOutbound(tx, { conversation, type: MESSAGE_TYPES.TEMPLATE, text, idempotencyData }, ctx);
        return { cmsId, text, contact: conversation.cnv_contact, account: row, params: [firstName(ownerName), clinic?.cli_name ?? ""] };
      });
      return dispatchMessage(
        { cmsId: prepared.cmsId, contact: prepared.contact, type: MESSAGE_TYPES.TEMPLATE, text: prepared.text, template: { name: RESUME_TEMPLATE_NAME, params: prepared.params } },
        prepared.account,
        ctx
      );
    },
  });

/**
 * Reintenta un saliente FAILED (no uno del celular ni un recordatorio): vuelve a PENDING con una actualización condicionada
 * (dos clics: sale una vez) y sale de nuevo. Un texto libre exige la ventana abierta; la plantilla no.
 */
export const retryMessage = async ({ cmsId, ctx }) => {
  const prepared = await withTransaction(async (tx) => {
    const message = await tx.tbl_conversation_messages.findFirst({
      where: { cms_id: cmsId, cli_id: ctx.cliId },
      select: { cms_id: true, cms_direction: true, cms_state: true, cms_type: true, cms_text: true, cms_from_phone: true, cnv_id: true, rem_id: true },
    });
    if (!message) throw notFound(MESSAGES.messageNotFound);
    // Un recordatorio fallido se reenvía desde Recordatorios (ADR-0018), con su propio aviso.
    if (message.rem_id) throw httpError(409, MESSAGES.retryReminder);
    if (message.cms_direction !== DIRECTIONS.OUT || message.cms_from_phone || message.cms_state !== MESSAGE_STATES.FAILED) throw httpError(409, MESSAGES.retryNotFailed);
    const account = await activeAccount(tx, ctx);
    const conversation = await loadConversation(tx, message.cnv_id, ctx, { cnv_id: true, cnv_contact: true, cnv_last_inbound_at: true, own_id: true, tbl_owners: { select: { own_name: true } } });
    if (message.cms_type === MESSAGE_TYPES.TEXT && !isWindowOpen(conversation.cnv_last_inbound_at)) throw httpError(409, MESSAGES.windowClosed);
    if (message.cms_type === MESSAGE_TYPES.TEMPLATE) {
      const problem = await templateProblem(conversation.own_id);
      if (problem) throw httpError(409, problem);
    }
    const { count } = await tx.tbl_conversation_messages.updateMany({
      where: { cms_id: cmsId, cli_id: ctx.cliId, cms_state: MESSAGE_STATES.FAILED },
      data: { cms_state: MESSAGE_STATES.PENDING, cms_error: null },
    });
    if (count === 0) throw httpError(409, MESSAGES.retryNotFailed);
    const clinic = message.cms_type === MESSAGE_TYPES.TEMPLATE ? await tx.tbl_clinics.findFirst({ where: { cli_id: ctx.cliId }, select: { cli_name: true } }) : null;
    return { message, account, conversation, clinic };
  });
  const { message, account, conversation, clinic } = prepared;
  const template =
    message.cms_type === MESSAGE_TYPES.TEMPLATE ? { name: RESUME_TEMPLATE_NAME, params: [firstName(conversation.tbl_owners?.own_name), clinic?.cli_name ?? ""] } : undefined;
  return dispatchMessage({ cmsId, contact: conversation.cnv_contact, type: message.cms_type, text: message.cms_text, template }, account, ctx);
};

// ---------------------------------------------------------------------------------------------
// Gestión (ficha 13.10): ligar, asignar, cerrar y reabrir, con bitácora CONVERSACION. Actualizaciones
// simples de la conversación (ADR-0023, "Transacciones"); cerrar y reabrir se condicionan al estado.
// ---------------------------------------------------------------------------------------------

const auditConversation = (tx, cnvId, operation, changes, ctx) => writeAudit(tx, { entity: AUDIT_ENTITIES.CONVERSATION, recordId: cnvId, operation, ctx, changes });

/**
 * Liga (o cambia, o quita con ownId null) el propietario y la mascota. Propietario y mascota de la
 * clínica y la mascota del propietario. Sin `petId`, si el propietario tiene una sola mascota activa,
 * queda elegida; con petId null, ninguna.
 */
export const linkConversation = ({ cnvId, ownId, petId, ctx }) =>
  withTransaction(async (tx) => {
    const before = await loadConversation(tx, cnvId, ctx, { cnv_id: true, own_id: true, pet_id: true });
    let nextPet = null;
    if (ownId) {
      const owner = await tx.tbl_owners.findFirst({ where: { own_id: ownId, cli_id: ctx.cliId, sta_id: { not: DELETED_STATUS } }, select: { own_id: true } });
      if (!owner) throw httpError(400, MESSAGES.ownerMissing);
      if (petId) {
        const pet = await tx.tbl_pets.findFirst({ where: { pet_id: petId, cli_id: ctx.cliId, sta_id: { not: DELETED_STATUS } }, select: { own_id: true } });
        if (!pet) throw httpError(400, MESSAGES.petMissing);
        if (pet.own_id !== ownId) throw httpError(400, MESSAGES.petOfOtherOwner);
        nextPet = petId;
      } else if (petId === undefined) {
        nextPet = await singleActivePetId(tx, ownId, ctx);
      }
    } else if (petId) {
      throw httpError(400, MESSAGES.petOfOtherOwner);
    }
    const nextOwner = ownId ?? null;
    await tx.tbl_conversations.update({ where: { cnv_id: cnvId, cli_id: ctx.cliId }, data: { own_id: nextOwner, pet_id: nextPet, cnv_update_by: ctx.useId } });
    const changes = [
      { field: "own_id", oldValue: before.own_id, newValue: nextOwner },
      { field: "pet_id", oldValue: before.pet_id, newValue: nextPet },
    ].filter((change) => change.oldValue !== change.newValue);
    if (changes.length) await auditConversation(tx, cnvId, AUDIT_OPERATIONS.UPDATE, changes, ctx);
    return { message: nextOwner ? "Conversación ligada." : "Conversación sin propietario.", ownId: nextOwner, petId: nextPet };
  });

/** Asigna a un usuario activo de la clínica, o quita la asignación con useId null. */
export const assignConversation = ({ cnvId, useId, ctx }) =>
  withTransaction(async (tx) => {
    const before = await loadConversation(tx, cnvId, ctx, { cnv_id: true, use_id_assigned: true });
    if (useId) {
      const user = await tx.tbl_users.findFirst({ where: { use_id: useId, cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { use_id: true } });
      if (!user) throw httpError(400, MESSAGES.userMissing);
    }
    const next = useId ?? null;
    await tx.tbl_conversations.update({ where: { cnv_id: cnvId, cli_id: ctx.cliId }, data: { use_id_assigned: next, cnv_update_by: ctx.useId } });
    if (before.use_id_assigned !== next) {
      await auditConversation(tx, cnvId, AUDIT_OPERATIONS.ASSIGN, [{ field: "use_id_assigned", oldValue: before.use_id_assigned, newValue: next }], ctx);
    }
    return { message: next ? "Conversación asignada." : "Conversación sin asignar.", assignedUseId: next };
  });

const changeState = ({ cnvId, from, to, operation, conflict, message, ctx }) =>
  withTransaction(async (tx) => {
    await loadConversation(tx, cnvId, ctx, { cnv_id: true });
    const { count } = await tx.tbl_conversations.updateMany({ where: { cnv_id: cnvId, cli_id: ctx.cliId, cnv_state: from }, data: { cnv_state: to, cnv_update_by: ctx.useId } });
    if (count === 0) throw httpError(409, conflict);
    await auditConversation(tx, cnvId, operation, [{ field: "cnv_state", oldValue: from, newValue: to }], ctx);
    return { message, state: to };
  });

export const closeConversation = ({ cnvId, ctx }) =>
  changeState({ cnvId, from: CONVERSATION_STATES.OPEN, to: CONVERSATION_STATES.CLOSED, operation: AUDIT_OPERATIONS.CLOSE, conflict: MESSAGES.alreadyClosed, message: "Conversación cerrada.", ctx });

export const reopenConversation = ({ cnvId, ctx }) =>
  changeState({ cnvId, from: CONVERSATION_STATES.CLOSED, to: CONVERSATION_STATES.OPEN, operation: AUDIT_OPERATIONS.REOPEN, conflict: MESSAGES.alreadyOpen, message: "Conversación reabierta.", ctx });

// ---------------------------------------------------------------------------------------------
// Simular un mensaje del propietario (decisión 10): solo con la cuenta simulada y fuera de producción.
// Pasa por la misma recepción que el webhook, con un id SIMIN-<uuid>.
// ---------------------------------------------------------------------------------------------

export const simulateInbound = async ({ from, name, text }, ctx) => {
  const account = await loadAccount(prisma, ctx);
  if (isProduction() || account?.wac_state !== ACCOUNT_STATES.ACTIVE || account.wac_provider !== SIMULATED) throw httpError(409, MESSAGES.simulateOnly);
  const waId = e164ToWaId(normalizeMobile(from));
  const value = {
    messaging_product: "whatsapp",
    metadata: { display_phone_number: e164ToWaId(account.wac_display_phone), phone_number_id: account.wac_phone_number_id },
    contacts: [{ profile: { name: name || null }, wa_id: waId }],
    messages: [{ from: waId, id: `SIMIN-${randomUUID()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: String(text) } }],
  };
  const result = await ingestChange({ field: "messages", value }, account, ctx);
  return { message: "Mensaje simulado recibido.", cnvId: result.cnvIds[0] ?? null };
};
