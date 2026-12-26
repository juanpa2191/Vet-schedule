// Configuración validada del entorno. Un valor obligatorio ausente o inválido hace fallar el
// arranque (ADR-0001, decisión 6; DEC-002: un JWT_REFRESH_EXPIRES_IN inválido hace fallar el arranque).
import fs from "node:fs";
import path from "node:path";
import { SERVER_ROOT } from "../../bootstrap/loadEnv.js";

const DURATION_UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

/** Convierte "15m", "7d", "12h" o "30s" a milisegundos. Lanza si el formato no es válido. */
export const parseDuration = (value, name) => {
  const match = /^(\d+)\s*([smhd])$/.exec(String(value ?? "").trim());
  if (!match || Number(match[1]) <= 0) {
    throw new Error(`${name} inválido: "${value}". Usa un número con unidad s, m, h o d (por ejemplo 15m o 7d).`);
  }
  return Number(match[1]) * DURATION_UNITS[match[2]];
};

const required = (name) => {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Falta la variable de entorno ${name} en server/.env.`);
  }
  return value.trim();
};

const isProduction = process.env.NODE_ENV === "production";

/**
 * Carpeta de los archivos subidos (ADR-0020, DEC-049): FILES_DIR o, si falta, server/storage. Se crea si
 * no existe; una ruta relativa se resuelve desde server/.
 */
const resolveFilesDir = () => {
  const dir = path.resolve(SERVER_ROOT, (process.env.FILES_DIR || "").trim() || "storage");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
};

const jwtSecret = required("JWT_SECRET");
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET debe tener al menos 32 caracteres.");
}

export const ENV = Object.freeze({
  isProduction,
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 4000,
  appName: process.env.APP_NAME || "template",
  databaseUrl: required("DATABASE_URL"),
  dbAutoSetup: !isProduction && process.env.DB_AUTO_SETUP !== "false",
  dbConnectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  jwtSecret,
  accessTtlMs: parseDuration(process.env.JWT_EXPIRES_IN || "15m", "JWT_EXPIRES_IN"),
  refreshTtlMs: parseDuration(process.env.JWT_REFRESH_EXPIRES_IN || "7d", "JWT_REFRESH_EXPIRES_IN"),
  filesDir: resolveFilesDir(),
  // Webhook de WhatsApp (ADR-0023, decisión 5). Vacíos: el webhook rechaza todo (falla cerrado).
  whatsappAppSecret: (process.env.WHATSAPP_APP_SECRET || "").trim(),
  whatsappVerifyToken: (process.env.WHATSAPP_VERIFY_TOKEN || "").trim(),
  corsOrigins: (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
});
