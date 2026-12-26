// Carga server/.env. En desarrollo, si no existe, lo crea desde .env.template generando los
// secretos (JWT_SECRET, SEED_ADMIN_PASSWORD, SEED_PLATFORM_PASSWORD, BILLING_SECRETS_KEY, MESSAGING_SECRETS_KEY,
// WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN) y
// FILES_DIR (server/storage), para que el primer arranque sea solo `npm run dev`
// (DEC-037). Nunca hay un secreto por defecto en el código (ADR-0001, decisión 6): se generan al azar
// y quedan solo en el .env local.
//
// Se importa primero en server.js, prisma.config.js, prisma/seed.js y scripts/: así las variables
// existen antes de que cualquier otro módulo lea process.env.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

export const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ENV_PATH = path.join(SERVER_ROOT, ".env");
const TEMPLATE_PATH = path.join(SERVER_ROOT, ".env.template");

const GENERATED_SECRETS = {
  JWT_SECRET: () => crypto.randomBytes(48).toString("base64url"),
  SEED_ADMIN_PASSWORD: () => `${crypto.randomBytes(9).toString("base64url")}9a`,
  SEED_PLATFORM_PASSWORD: () => `${crypto.randomBytes(9).toString("base64url")}9a`,
  // Llave de 32 bytes con la que se cifran las credenciales del proveedor de facturación (ADR-0017).
  BILLING_SECRETS_KEY: () => crypto.randomBytes(32).toString("base64"),
  // La de las credenciales del canal de los recordatorios (ADR-0018, decisión 10).
  MESSAGING_SECRETS_KEY: () => crypto.randomBytes(32).toString("base64"),
  // Valores de prueba del webhook de WhatsApp (ADR-0023): en producción salen de la app de Meta.
  WHATSAPP_APP_SECRET: () => crypto.randomBytes(32).toString("hex"),
  WHATSAPP_VERIFY_TOKEN: () => crypto.randomBytes(24).toString("base64url"),
  // No es un secreto: la carpeta de los archivos subidos en desarrollo (ADR-0020, DEC-049).
  FILES_DIR: () => path.join(SERVER_ROOT, "storage"),
};

const fillGeneratedSecrets = (content) =>
  content
    .split(/\r?\n/)
    .map((line) => {
      const match = /^([A-Z0-9_]+)=\s*$/.exec(line);
      const generate = match && GENERATED_SECRETS[match[1]];
      return generate ? `${match[1]}=${generate()}` : line;
    })
    .join("\n");

const createEnvFromTemplate = () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Falta server/.env. En producción se crea a mano; nunca se genera.");
  }
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error("Falta server/.env.template: no se puede crear server/.env.");
  }
  fs.writeFileSync(ENV_PATH, fillGeneratedSecrets(fs.readFileSync(TEMPLATE_PATH, "utf8")), { mode: 0o600 });
  console.warn(
    "[env] Se creó server/.env desde .env.template con secretos generados. " +
      "Revisa DATABASE_URL; el usuario administrador inicial está en SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD."
  );
};

// En tests el entorno lo fija test/helpers/setupEnv.js: no se crea ni se lee .env.
if (process.env.NODE_ENV !== "test") {
  if (!fs.existsSync(ENV_PATH)) createEnvFromTemplate();
  dotenv.config({ path: ENV_PATH, quiet: true });
}
