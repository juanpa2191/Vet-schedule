import { logger } from "../../../common/configs/logger.config.js";
import { processWebhook, runDownloads, SIGNATURE_HEADER, verifySignature, verifySubscription } from "./whatsappWebhook.service.js";

/**
 * GET: verificación de la suscripción de Meta. Responde el hub.challenge en texto plano si hub.mode es
 * "subscribe" y hub.verify_token coincide con WHATSAPP_VERIFY_TOKEN; si no, 403.
 */
export const verifyWebhookController = (req, res) => {
  const challenge = verifySubscription({ mode: req.query["hub.mode"], token: req.query["hub.verify_token"], challenge: req.query["hub.challenge"] });
  if (challenge === null) return res.status(403).json({ success: false, message: "Verificación rechazada." });
  return res.status(200).type("text/plain").send(challenge);
};

/**
 * POST: una entrega de Meta. El cuerpo llega crudo (express.raw en app.js, solo para esta ruta): la firma
 * se verifica antes de leerlo; sin firma o con una inválida, 401 sin escribir nada. Responde 200 después
 * del commit; los archivos se descargan después de responder. Un error de la BD responde 500 y Meta reintenta.
 */
export const receiveWebhookController = async (req, res, next) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!verifySignature(raw, req.get(SIGNATURE_HEADER))) return res.status(401).json({ success: false, message: "Firma inválida." });
  let payload;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, message: "El cuerpo no es JSON válido." });
  }
  try {
    const { downloads } = await processWebhook(payload, { ip: req.ip ?? null });
    res.status(200).json({ success: true });
    if (downloads.length) runDownloads(downloads).catch((err) => logger.error(`[whatsapp-webhook] las descargas fallaron: ${err.message}`));
    return undefined;
  } catch (err) {
    return next(err);
  }
};
