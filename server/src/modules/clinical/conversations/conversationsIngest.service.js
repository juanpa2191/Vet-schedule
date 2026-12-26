// Recepción de la bandeja de WhatsApp (ADR-0023, decisión 5; fichas 13.5 y 13.6). La llama el webhook
// (app/whatsappWebhook), que ya encontró la clínica por el número y abrió su alcance, y la simulación
// de un mensaje entrante (simulate_inbound), con la clínica de la sesión. Todo filtra además por
// ctx.cliId (segunda barrera, ADR-0005).
//
// - Una transacción por cambio de Meta (`entry[].changes[]`): mensajes recibidos, ecos de lo que la
//   clínica contestó desde el celular (coexistencia) y cambios de estado de los salientes.
// - Un mensaje se guarda una sola vez (DOM-35): si su id de WhatsApp ya está, se ignora (un reintento
//   de Meta es inofensivo).
// - El texto de un mensaje es dato del propietario: se guarda y se muestra, nunca se interpreta.
// - Los archivos se descargan después del commit (`downloadPendingMedia`).
import { prisma } from "../../../common/configs/prismaClient.js";
import { logger } from "../../../common/configs/logger.config.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withTransaction } from "../../../common/services/transaction.service.js";
import { buildStorageKey, deleteFile, saveFile } from "../../../common/services/fileStorage.service.js";
import { newId } from "../../../common/utils/id.utils.js";
import { decryptSecret, MESSAGING_KEY } from "../../../common/utils/secrets.utils.js";
import { cleanOriginalName } from "../attachments/attachmentsTerms.js";
import { whatsappProviderFor } from "./whatsappProviders.js";
import {
  ACCOUNT_STATES,
  CONVERSATION_STATES,
  detectMediaMime,
  DIRECTIONS,
  isAllowedMedia,
  MEDIA_MAX_BYTES,
  MESSAGE_STATES,
  MESSAGE_TYPES,
  MESSAGES,
  messageTypeOf,
  nextOutboundState,
  previewOf,
  providerTime,
  shortError,
  statesBefore,
  unsupportedText,
  waIdToE164,
} from "./conversationsTerms.js";

const TEXT_MAX = 8192;
const MEDIA_PREVIEW = Object.freeze({ IMAGE: "Foto", DOCUMENT: "Documento", AUDIO: "Nota de voz" });

const list = (value) => (Array.isArray(value) ? value : []);
const later = (a, b) => (a && new Date(a).getTime() > b.getTime() ? new Date(a) : b);
const textOf = (value) => (typeof value === "string" && value.length ? value.slice(0, TEXT_MAX) : null);

/** Cuenta en la forma que recibe el proveedor: ids y credenciales descifradas (nunca salen de aquí). */
export const toProviderAccount = (row) => ({
  phoneNumberId: row.wac_phone_number_id,
  wabaId: row.wac_waba_id ?? null,
  credentials: row.wac_credentials_enc ? JSON.parse(decryptSecret(row.wac_credentials_enc, MESSAGING_KEY)) : null,
});

/** Cuenta ACTIVE de la clínica, o null (sin número conectado, desconectado o suspendido). */
export const activeWhatsappAccount = (client, ctx) =>
  client.tbl_whatsapp_accounts.findFirst({ where: { cli_id: ctx.cliId, wac_state: ACCOUNT_STATES.ACTIVE } });

/** La única mascota activa del propietario, o null si tiene ninguna o varias (decisión 4). */
export const singleActivePetId = async (client, ownId, ctx) => {
  const pets = await client.tbl_pets.findMany({ where: { cli_id: ctx.cliId, own_id: ownId, sta_id: ACTIVE_STATUS, pet_deceased_at: null }, select: { pet_id: true }, take: 2 });
  return pets.length === 1 ? pets[0].pet_id : null;
};

/**
 * Ligado automático (decisión 4): exactamente un propietario activo de la clínica con ese celular E.164;
 * y su mascota, si tiene una sola activa. Si hay varios o ninguno, la conversación queda "Sin identificar".
 */
export const autoLinkFor = async (client, contact, ctx) => {
  const owners = await client.tbl_owners.findMany({ where: { cli_id: ctx.cliId, own_mobile: contact, sta_id: ACTIVE_STATUS }, select: { own_id: true }, take: 2 });
  if (owners.length !== 1) return { own_id: null, pet_id: null };
  return { own_id: owners[0].own_id, pet_id: await singleActivePetId(client, owners[0].own_id, ctx) };
};

/**
 * Conversación del contacto, creada si no existe. Un mensaje recibido sube los no leídos, mueve la
 * ventana y reabre una conversación cerrada; un eco del celular o un recordatorio solo mueve el último
 * mensaje. Una conversación nueva se liga con `link` si viene (recordatorio) o con el ligado automático
 * si es un recibido; una que ya existe conserva su ligado.
 */
const touchConversation = async (tx, { contact, contactName, at, inbound, preview, link: givenLink }, ctx) => {
  const existing = await tx.tbl_conversations.findFirst({ where: { cli_id: ctx.cliId, cnv_contact: contact } });
  if (!existing) {
    const link = givenLink ?? (inbound ? await autoLinkFor(tx, contact, ctx) : { own_id: null, pet_id: null });
    return tx.tbl_conversations.create({
      data: {
        cnv_id: newId(),
        cli_id: ctx.cliId,
        cnv_contact: contact,
        cnv_contact_name: contactName,
        ...link,
        cnv_state: CONVERSATION_STATES.OPEN,
        cnv_last_inbound_at: inbound ? at : null,
        cnv_last_message_at: at,
        cnv_last_preview: preview,
        cnv_unread: inbound ? 1 : 0,
      },
    });
  }
  const newest = !existing.cnv_last_message_at || at.getTime() >= new Date(existing.cnv_last_message_at).getTime();
  const data = {
    cnv_last_message_at: later(existing.cnv_last_message_at, at),
    ...(newest ? { cnv_last_preview: preview } : {}),
    ...(inbound
      ? {
          cnv_last_inbound_at: later(existing.cnv_last_inbound_at, at),
          cnv_unread: { increment: 1 },
          cnv_state: CONVERSATION_STATES.OPEN,
          ...(contactName ? { cnv_contact_name: contactName } : {}),
        }
      : {}),
  };
  return tx.tbl_conversations.update({ where: { cnv_id: existing.cnv_id, cli_id: ctx.cliId }, data });
};

const alreadyStored = async (tx, providerId, ctx) =>
  Boolean(await tx.tbl_conversation_messages.findFirst({ where: { cli_id: ctx.cliId, cms_provider_id: providerId }, select: { cms_id: true } }));

/** Texto, archivo pendiente y nombre de un mensaje recibido según su tipo. */
const inboundBody = (msg, type) => {
  if (type === MESSAGE_TYPES.TEXT) return { text: textOf(msg.text?.body) };
  if (type === MESSAGE_TYPES.UNSUPPORTED) return { text: unsupportedText(msg.type) };
  const media = msg[msg.type] ?? {};
  const caption = textOf(media.caption);
  if (!media.id) return { text: caption ? `${caption}\n\n${MESSAGES.downloadFailed}` : MESSAGES.downloadFailed };
  return { text: caption, mediaId: String(media.id), fileName: type === MESSAGE_TYPES.DOCUMENT ? (media.filename ?? null) : null };
};

const saveInbound = async (tx, msg, names, ctx, now) => {
  const contact = waIdToE164(msg?.from);
  if (!contact || !msg?.id) return null;
  const providerId = String(msg.id).slice(0, 128);
  if (await alreadyStored(tx, providerId, ctx)) return null;
  const at = providerTime(msg.timestamp, now);
  const type = messageTypeOf(msg.type);
  const body = inboundBody(msg, type);
  const conversation = await touchConversation(
    tx,
    { contact, contactName: names.get(String(msg.from)) ?? null, at, inbound: true, preview: previewOf(body.text) ?? MEDIA_PREVIEW[type] ?? null },
    ctx
  );
  const cmsId = newId();
  await tx.tbl_conversation_messages.create({
    data: {
      cms_id: cmsId,
      cli_id: ctx.cliId,
      cnv_id: conversation.cnv_id,
      cms_direction: DIRECTIONS.IN,
      cms_type: type,
      cms_text: body.text,
      cms_provider_id: providerId,
      cms_state: MESSAGE_STATES.RECEIVED,
      cms_at: at,
    },
  });
  return { cnvId: conversation.cnv_id, media: body.mediaId ? { cmsId, mediaId: body.mediaId, type, fileName: body.fileName, caption: body.text } : null };
};

/** Eco de lo que la clínica contestó desde la app del celular (coexistencia): saliente, ya enviado. */
const saveEcho = async (tx, echo, ctx, now) => {
  const contact = waIdToE164(echo?.to);
  if (!contact || !echo?.id) return null;
  const providerId = String(echo.id).slice(0, 128);
  if (await alreadyStored(tx, providerId, ctx)) return null;
  const at = providerTime(echo.timestamp, now);
  const isText = echo.type === "text" && textOf(echo.text?.body);
  const text = isText ? textOf(echo.text.body) : MESSAGES.echoUnsupported;
  const conversation = await touchConversation(tx, { contact, contactName: null, at, inbound: false, preview: previewOf(text) }, ctx);
  await tx.tbl_conversation_messages.create({
    data: {
      cms_id: newId(),
      cli_id: ctx.cliId,
      cnv_id: conversation.cnv_id,
      cms_direction: DIRECTIONS.OUT,
      cms_type: isText ? MESSAGE_TYPES.TEXT : MESSAGE_TYPES.UNSUPPORTED,
      cms_text: text,
      cms_provider_id: providerId,
      cms_state: MESSAGE_STATES.SENT,
      cms_from_phone: true,
      cms_at: at,
    },
  });
  return conversation.cnv_id;
};

const statusError = (errors) => {
  const first = list(errors)[0] ?? {};
  return shortError(first.error_data?.details || first.message || first.title || "WhatsApp no entregó el mensaje.");
};

/** Cambio de estado de un saliente de esta clínica, sin retroceder (SENT < DELIVERED < READ). */
const applyStatus = async (tx, status, ctx) => {
  if (!status?.id) return false;
  const message = await tx.tbl_conversation_messages.findFirst({
    where: { cli_id: ctx.cliId, cms_provider_id: String(status.id).slice(0, 128), cms_direction: DIRECTIONS.OUT },
    select: { cms_id: true, cms_state: true },
  });
  if (!message) return false;
  const target = nextOutboundState(message.cms_state, status.status);
  if (!target) return false;
  const { count } = await tx.tbl_conversation_messages.updateMany({
    where: { cms_id: message.cms_id, cli_id: ctx.cliId, cms_state: { in: statesBefore(target) } },
    data: { cms_state: target, ...(target === MESSAGE_STATES.FAILED ? { cms_error: statusError(status.errors) } : {}) },
  });
  return count > 0;
};

const saveEchoes = async (tx, value, { touched, now }, ctx) => {
  for (const echo of list(value?.message_echoes)) {
    const cnvId = await saveEcho(tx, echo, ctx, now);
    if (cnvId) touched.add(cnvId);
  }
};

const saveMessages = async (tx, value, { touched, media, now }, ctx) => {
  const names = new Map(list(value?.contacts).map((contact) => [String(contact?.wa_id), textOf(contact?.profile?.name)?.slice(0, 150) ?? null]));
  for (const msg of list(value?.messages)) {
    const saved = await saveInbound(tx, msg, names, ctx, now);
    if (!saved) continue;
    touched.add(saved.cnvId);
    if (saved.media) media.push(saved.media);
  }
};

/**
 * Guarda un cambio del webhook (`{ field, value }`) para la clínica de `account`, dentro de su alcance.
 * Devuelve las conversaciones tocadas y los archivos por descargar después del commit.
 */
export const ingestChange = async ({ field, value }, account, ctx) => {
  if (account.cli_id !== ctx.cliId) throw new Error("La cuenta de WhatsApp no es de la clínica del contexto.");
  const now = new Date();
  const touched = new Set();
  const media = [];
  let statuses = 0;
  await withTransaction(async (tx) => {
    if (field === "smb_message_echoes") await saveEchoes(tx, value, { touched, now }, ctx);
    else await saveMessages(tx, value, { touched, media, now }, ctx);
    for (const status of list(value?.statuses)) if (await applyStatus(tx, status, ctx)) statuses += 1;
  });
  return { cnvIds: [...touched], media, statuses };
};

const failedText = (caption) => (caption ? `${caption}\n\n${MESSAGES.downloadFailed}` : MESSAGES.downloadFailed);

/** Descarga un archivo recibido y lo deja en el mensaje; si falla o no es permitido, el mensaje lo dice. */
const downloadOne = async (item, provider, account, ctx) => {
  try {
    const { buffer } = await provider.downloadMedia(item.mediaId, toProviderAccount(account));
    const mime = detectMediaMime(buffer);
    if (!buffer?.length || buffer.length > MEDIA_MAX_BYTES || !isAllowedMedia(item.type, mime)) throw new Error("tipo o tamaño no permitido");
    const key = buildStorageKey({ cliId: ctx.cliId, attId: item.cmsId });
    await saveFile({ key, buffer });
    const { count } = await prisma.tbl_conversation_messages.updateMany({
      where: { cms_id: item.cmsId, cli_id: ctx.cliId, cms_file_key: null },
      data: { cms_file_key: key, cms_file_mime: mime, cms_file_size: buffer.length, cms_file_name: item.fileName ? cleanOriginalName(item.fileName) : null },
    });
    if (count === 0) await deleteFile(key);
    return true;
  } catch (err) {
    logger.warn(`[conversations] no se pudo descargar el archivo del mensaje ${item.cmsId}: ${err.message}`);
    await prisma.tbl_conversation_messages.updateMany({ where: { cms_id: item.cmsId, cli_id: ctx.cliId, cms_file_key: null }, data: { cms_text: failedText(item.caption) } });
    return false;
  }
};

/**
 * Después del commit (decisión 5): descarga cada archivo con el proveedor de la cuenta y lo guarda en
 * FILES_DIR con fileStorage.service, reconocido por el contenido (fotos, PDF, notas de voz; hasta 16 MB).
 * Devuelve cuántos quedaron guardados.
 */
export const downloadPendingMedia = async (media, account, ctx) => {
  const provider = whatsappProviderFor(account.wac_provider);
  let saved = 0;
  for (const item of media) {
    if (!provider) {
      await prisma.tbl_conversation_messages.updateMany({ where: { cms_id: item.cmsId, cli_id: ctx.cliId, cms_file_key: null }, data: { cms_text: failedText(item.caption) } });
      continue;
    }
    if (await downloadOne(item, provider, account, ctx)) saved += 1;
  }
  return saved;
};

/**
 * Recordatorio enviado por la cuenta de WhatsApp de la clínica (ficha 13.14, ADR-0023 decisión 2): lo
 * deja como saliente TEMPLATE con `rem_id` en la conversación del celular del propietario, dentro de la
 * transacción `tx` que también cierra el aviso. Si la conversación no existe se crea ligada al
 * propietario y a la mascota del aviso; una que existe conserva su ligado. Mueve el último mensaje y la
 * vista previa, nunca los no leídos ni la ventana de 24 horas (no es un mensaje del propietario).
 * `state`: SENT o DELIVERED con `providerId`, o FAILED con `error`.
 */
export const recordReminderMessage = async (tx, { cmsId, contact, ownId, petId, remId, text, state, providerId, error, at = new Date() }, ctx) => {
  const conversation = await touchConversation(
    tx,
    { contact, contactName: null, at, inbound: false, preview: previewOf(text), link: { own_id: ownId ?? null, pet_id: petId ?? null } },
    ctx
  );
  await tx.tbl_conversation_messages.create({
    data: {
      cms_id: cmsId,
      cli_id: ctx.cliId,
      cnv_id: conversation.cnv_id,
      cms_direction: DIRECTIONS.OUT,
      cms_type: MESSAGE_TYPES.TEMPLATE,
      cms_text: text,
      cms_provider_id: providerId ? String(providerId).slice(0, 128) : null,
      cms_state: state,
      cms_error: error ? shortError(error) : null,
      rem_id: remId,
      cms_at: at,
    },
  });
  return conversation.cnv_id;
};
