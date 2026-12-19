// Límite general de /api por IP (DEC-011) y límite estricto de autenticación (DEC-003).
import rateLimit from "express-rate-limit";

const limited = (message) => (_req, res) => res.status(429).json({ success: false, message });

export const apiRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 1000,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: limited("Demasiadas peticiones. Espera unos minutos."),
});

// 10 fallos cada 15 minutos por IP en /api/auth/*; los aciertos no cuentan.
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: limited("Demasiados intentos. Espera unos minutos antes de volver a intentar."),
});
