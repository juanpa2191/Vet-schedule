// Cifrado de credenciales (ADR-0017, decisión 15): AES-256-GCM; lo alterado o sin llave no se descifra.
import crypto from "node:crypto";
import { decryptSecret, encryptSecret, hasSecretsKey, SecretsKeyError } from "../../../src/common/utils/secrets.utils.js";

const ORIGINAL = process.env.BILLING_SECRETS_KEY;
afterEach(() => {
  process.env.BILLING_SECRETS_KEY = ORIGINAL;
});

describe("secrets.utils", () => {
  beforeEach(() => {
    process.env.BILLING_SECRETS_KEY = crypto.randomBytes(32).toString("base64");
  });

  it("cifra y descifra; dos cifrados del mismo texto son distintos (IV aleatorio)", () => {
    const a = encryptSecret('{"token":"x"}');
    const b = encryptSecret('{"token":"x"}');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^v1:/);
    expect(a).not.toContain("token");
    expect(decryptSecret(a)).toBe('{"token":"x"}');
  });

  it("un texto alterado o con otra llave no se descifra", () => {
    const stored = encryptSecret("secreto");
    const parts = stored.split(":");
    parts[3] = Buffer.from("otro").toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
    process.env.BILLING_SECRETS_KEY = crypto.randomBytes(32).toString("base64");
    expect(() => decryptSecret(stored)).toThrow();
    expect(() => decryptSecret("basura")).toThrow(SecretsKeyError);
  });

  it("sin una llave de 32 bytes no cifra y lo dice", () => {
    process.env.BILLING_SECRETS_KEY = "corta";
    expect(hasSecretsKey()).toBe(false);
    expect(() => encryptSecret("x")).toThrow(/BILLING_SECRETS_KEY/);
  });
});
