// Límite general de /api por IP (DEC-011) y límite estricto de autenticación (DEC-003).
import rateLimit from "express-rate-limit";
import { REFRESH_COOKIE } from "../services/session.service.js";

const limited = (message) => (_req, res) => res.status(429).json({ success: false, message });

// El tope es 1000 (DEC-011). API_RATE_LIMIT solo lo sube el recorrido del navegador (e2e/), que hace
// todas sus peticiones desde una sola IP y en pocos minutos; en desarrollo y producción no se define.
const apiLimit = () => Number.parseInt(process.env.API_RATE_LIMIT ?? "", 10) || 1000;

/** El webhook de WhatsApp (ADR-0023) tiene su propio límite (whatsappWebhook.routes.js): Meta entrega desde pocas IPs. */
const WHATSAPP_WEBHOOK_PATH = "/api/app/whatsappWebhook";
const isWhatsappWebhook = (req) => {
  const path = (req.originalUrl ?? "").split("?")[0];
  return path === WHATSAPP_WEBHOOK_PATH || path === `${WHATSAPP_WEBHOOK_PATH}/`;
};

export const apiRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: apiLimit,
  skip: isWhatsappWebhook,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: limited("Demasiadas peticiones. Espera unos minutos."),
});

/**
 * Abrir la app sin sesión hace un POST /api/auth/refresh sin cookie de renovación, que responde 401.
 * No es un intento de entrar: no cuenta en el límite. Si contara, varias personas en la misma red de
 * una clínica gastarían los intentos con solo abrir la app (lo encontró el recorrido de e2e/, 2026-12-22).
 * Una renovación CON cookie que falla sí cuenta, igual que un login fallido.
 */
export const isAnonymousRefresh = (req) => req.method === "POST" && `${req.baseUrl}${req.path}` === "/api/auth/refresh" && !req.cookies?.[REFRESH_COOKIE];

// 10 fallos cada 15 minutos por IP en /api/auth/*; los aciertos y la apertura sin sesión no cuentan.
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  skip: isAnonymousRefresh,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: limited("Demasiados intentos. Espera unos minutos antes de volver a intentar."),
});

