// Cifrado de secretos guardados en la BD (ADR-0017, decisión 15; ADR-0018, decisión 10): credenciales del
// proveedor de factura electrónica (llave BILLING_SECRETS_KEY, la de por defecto) y del canal de los
// recordatorios (MESSAGING_SECRETS_KEY) de cada clínica. AES-256-GCM con una llave de 32 bytes en base64
// que vive solo en server/.env. Sin dependencias: crypto de Node.
//
// Formato guardado: "v1:<iv base64>:<tag base64>:<cifrado base64>". Un texto alterado no se descifra
// (GCM verifica la etiqueta). El valor descifrado nunca va a respuestas, bitácora ni logs.
import crypto from "node:crypto";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";

export class SecretsKeyError extends Error {
  constructor(message) {
    super(message);
    this.name = "SecretsKeyError";
  }
}

export const BILLING_KEY = "BILLING_SECRETS_KEY";
export const MESSAGING_KEY = "MESSAGING_SECRETS_KEY";

const key = (name) => {
  const raw = process.env[name] ?? "";
  const buffer = Buffer.from(raw, "base64");
  if (buffer.length !== 32) {
    throw new SecretsKeyError(`Falta ${name} en server/.env (32 bytes en base64): no se pueden guardar ni leer credenciales.`);
  }
  return buffer;
};

/** ¿Hay una llave válida configurada (por defecto, la de facturación)? */
export const hasSecretsKey = (name = BILLING_KEY) => {
  try {
    key(name);
    return true;
  } catch {
    return false;
  }
};

/** Cifra un texto. */
export const encryptSecret = (plain, name = BILLING_KEY) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key(name), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(":");
};

/** Descifra lo que produjo encryptSecret; lanza si el texto fue alterado o la llave cambió. */
export const decryptSecret = (stored, name = BILLING_KEY) => {
  const [version, iv, tag, data] = String(stored ?? "").split(":");
  if (version !== VERSION || !iv || !tag || !data) throw new SecretsKeyError("El secreto guardado no tiene el formato esperado.");
  const decipher = crypto.createDecipheriv(ALGORITHM, key(name), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
};
