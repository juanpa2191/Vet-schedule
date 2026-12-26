// Webhook de WhatsApp (ADR-0023, decisión 5): ruta pública, sin sesión, con su propio límite de
// peticiones (600 por minuto). GET verifica la suscripción; POST recibe las entregas firmadas.
import express from "express";
import rateLimit from "express-rate-limit";
import { receiveWebhookController, verifyWebhookController } from "./whatsappWebhook.controller.js";

// 600 por minuto por IP, aparte del límite general de /api (que no cuenta esta ruta).
export const whatsappWebhookRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ success: false, message: "Demasiadas peticiones al webhook." }),
});

const routes = express.Router();

routes.get("/", whatsappWebhookRateLimit, verifyWebhookController);
routes.post("/", whatsappWebhookRateLimit, receiveWebhookController);

export default routes;
