// Webhook de WhatsApp (ADR-0023, decisión 5; ficha 13.7): la única ruta de escritura sin sesión de la app.
// - La firma X-Hub-Signature-256 ("sha256=<hex>", HMAC SHA-256 del cuerpo crudo con WHATSAPP_APP_SECRET)
//   se verifica en tiempo constante ANTES de interpretar el cuerpo.
// - La clínica sale del id del número (`metadata.phone_number_id` → tbl_whatsapp_accounts): es la única
//   lectura entre clínicas (runWithoutClinicScope). El resto corre dentro de runInClinicScope de esa
//   clínica, así que un mensaje o un estado que entra por el número de A nunca toca datos de B.
// - Un número desconocido o una cuenta que no está ACTIVE se descarta (200, para que Meta no reintente)
//   y deja un evento de seguridad en la bitácora, sin el contenido.
import crypto from "node:crypto";
import { prisma } from "../../../common/configs/prismaClient.js";
import { ENV } from "../../../common/configs/env.config.js";
import { logger } from "../../../common/configs/logger.config.js";
import { anonymousContext, AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAuditEvent } from "../../../common/services/audit.service.js";
import { runInClinicScope, runWithoutClinicScope } from "../../../common/services/clinicScope.service.js";
import { downloadPendingMedia, ingestChange } from "../../clinical/conversations/conversationsIngest.service.js";
import { ACCOUNT_STATES } from "../../clinical/conversations/conversationsTerms.js";

export const SIGNATURE_HEADER = "X-Hub-Signature-256";
const HANDLED_FIELDS = new Set(["messages", "smb_message_echoes"]);

const list = (value) => (Array.isArray(value) ? value : []);

/** Comparación de tiempo constante entre dos textos (largos distintos: falso, sin comparar). */
const safeEqual = (a, b) => {
  const left = Buffer.from(String(a ?? ""), "utf8");
  const right = Buffer.from(String(b ?? ""), "utf8");
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
};

/** ¿La firma de Meta corresponde al cuerpo crudo? Sin secreto configurado, nunca. */
export const verifySignature = (rawBody, header, secret = ENV.whatsappAppSecret) => {
  if (!secret || !Buffer.isBuffer(rawBody) || typeof header !== "string" || !header.startsWith("sha256=")) return false;
  const expected = `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  return safeEqual(header.toLowerCase(), expected);
};

/** Verificación de la suscripción (GET): devuelve el hub.challenge si el token coincide, o null. */
export const verifySubscription = ({ mode, token, challenge }, expected = ENV.whatsappVerifyToken) => {
  if (mode !== "subscribe" || !expected || !safeEqual(token, expected)) return null;
  return typeof challenge === "string" && challenge.length > 0 && challenge.length <= 200 ? challenge : null;
};

/** La única lectura entre clínicas: la cuenta dueña del número. */
const findAccount = (phoneNumberId) => runWithoutClinicScope(() => prisma.tbl_whatsapp_accounts.findUnique({ where: { wac_phone_number_id: phoneNumberId } }));

const discard = async (phoneNumberId, account, ip) => {
  const reason = account ? `cuenta ${account.wac_state}` : "número desconocido";
  logger.warn(`[whatsapp-webhook] entrega descartada (${reason}): ${phoneNumberId}`);
  await writeAuditEvent({
    entity: AUDIT_ENTITIES.WHATSAPP_ACCOUNT,
    recordId: String(phoneNumberId).slice(0, 50),
    operation: AUDIT_OPERATIONS.WEBHOOK_DISCARDED,
    ctx: anonymousContext(ip),
    changes: [{ field: "motivo", oldValue: null, newValue: reason }],
  });
};

/**
 * Guarda una entrega de Meta: una transacción por cambio, en el alcance de la clínica del número.
 * Devuelve las descargas pendientes, que se hacen después de responder (`runDownloads`).
 */
export const processWebhook = async (payload, { ip = null } = {}) => {
  const downloads = [];
  let discarded = 0;
  for (const entry of list(payload?.entry)) {
    for (const change of list(entry?.changes)) {
      const phoneNumberId = change?.value?.metadata?.phone_number_id;
      if (!HANDLED_FIELDS.has(change?.field) || typeof phoneNumberId !== "string" || !phoneNumberId) continue;
      const account = await findAccount(phoneNumberId);
      if (account?.wac_state !== ACCOUNT_STATES.ACTIVE) {
        await discard(phoneNumberId, account, ip);
        discarded += 1;
        continue;
      }
      // Autor de sistema: los mensajes recibidos no tienen autor del equipo.
      const ctx = { useId: null, cliId: account.cli_id, ip, operationId: crypto.randomUUID() };
      const result = await runInClinicScope(account.cli_id, () => ingestChange({ field: change.field, value: change.value }, account, ctx));
      if (result.media.length) downloads.push({ account, ctx, media: result.media });
    }
  }
  return { downloads, discarded };
};

/** Descargas después del commit, cada una en el alcance de su clínica. */
export const runDownloads = (downloads) =>
  Promise.all(downloads.map(({ account, ctx, media }) => runInClinicScope(account.cli_id, () => downloadPendingMedia(media, account, ctx))));
