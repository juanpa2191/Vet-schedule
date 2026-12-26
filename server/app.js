// Pipeline global de Express, en el orden de DEC-011:
// helmet → logger HTTP → CORS → body parsers (crudo solo en el webhook de WhatsApp) → cookie-parser → compression → limpieza de entrada
// → estáticos de la SPA → rate limit → /api → 404 JSON de /api → fallback de la SPA → manejador de errores.
import fs from "node:fs";
import path from "node:path";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { SERVER_ROOT } from "./src/bootstrap/loadEnv.js";
import { corsOptions } from "./src/common/configs/cors.config.js";
import { httpLogger } from "./src/common/middlewares/httpLogger.middleware.js";
import { sanitizeInput } from "./src/common/middlewares/sanitize.middleware.js";
import { apiRateLimit } from "./src/common/middlewares/rateLimit.middleware.js";
import { createErrorMiddleware } from "./src/common/middlewares/error.middleware.js";
import mainRoutes from "./src/modules/main.routes.js";
import { UNIQUES } from "./src/modules/main.uniques.js";

// Build de la SPA: client/dist (npm run build en client/). En desarrollo el cliente corre con Vite.
const SPA_DIR = path.resolve(SERVER_ROOT, "../client/dist");
const hasSpa = fs.existsSync(path.join(SPA_DIR, "index.html"));

export const createApp = () => {
  const app = express();
  app.disable("x-powered-by");
  // Detrás de un proxy (nginx), req.ip debe ser la IP del cliente para el rate limit y la bitácora.
  app.set("trust proxy", 1);

  // CSP por defecto de helmet, más `blob:` en img-src: las fotos y adjuntos se piden con la sesión y se
  // muestran con una URL blob: (ADR-0020, decisión 10; DEC-049). Sin esto el navegador las bloquea.
  app.use(helmet({ contentSecurityPolicy: { directives: { "img-src": ["'self'", "data:", "blob:"] } } }));
  app.use(httpLogger);
  app.use(cors(corsOptions));
  // Webhook de WhatsApp (ADR-0023, decisión 5): cuerpo crudo para verificar la firma antes de leerlo.
  // Va antes de express.json, que así no lo toca.
  app.use("/api/app/whatsappWebhook", express.raw({ type: "application/json", limit: "1mb" }));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(cookieParser());
  app.use(compression());
  app.use(sanitizeInput);

  // Los archivos de assets/ llevan su huella en el nombre: se guardan un año. El resto (index.html,
  // sw.js, manifest) se revalida siempre, para que una versión nueva llegue en la siguiente visita (DEC-039).
  if (hasSpa) {
    app.use(
      express.static(SPA_DIR, {
        index: false,
        setHeaders: (res, filePath) => {
          const hashed = filePath.includes(`${path.sep}assets${path.sep}`);
          res.setHeader("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
        },
      })
    );
  }

  app.use("/api", apiRateLimit, mainRoutes);
  // Una ruta /api inexistente responde 404 JSON, nunca el HTML de la SPA.
  app.use("/api", (_req, res) => res.status(404).json({ success: false, message: "Ruta no encontrada." }));

  if (hasSpa) {
    app.get("*", (_req, res) => res.sendFile(path.join(SPA_DIR, "index.html")));
  }

  app.use(createErrorMiddleware({ duplicateMessages: UNIQUES.messages }));
  return app;
};
