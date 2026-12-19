// Reglas puras de propietarios y consentimientos, sin BD (ADR-0007).
import { isValidNit } from "../../../common/utils/taxId.utils.js";

export const DOCUMENT_TYPES = Object.freeze(["CC", "NIT", "CE", "PAS", "TI", "OTHER"]);
export const CONSENT_METHODS = Object.freeze(["PAPER_SIGNED", "DIGITAL_FORM", "VERBAL_RECORDED"]);

/** Versión de la política de tratamiento de datos que acepta el propietario (ADR-0007, decisión 7). */
export const PRIVACY_POLICY_VERSION = "2026-12";

const DOCUMENT_FORMATS = Object.freeze({
  CC: /^\d{5,10}$/,
  TI: /^\d{8,11}$/,
  CE: /^[A-Z0-9]{3,15}$/,
  PAS: /^[A-Z0-9]{5,20}$/,
  OTHER: /^[A-Z0-9-]{3,20}$/,
});

/** Número del documento sin espacios ni puntos y en mayúsculas ("1.020.304" → "1020304"). */
export const normalizeDocumentNumber = (value) =>
  String(value ?? "")
    .replace(/[\s.]/g, "")
    .toUpperCase();

/** Formato del número según el tipo; el NIT lleva guion y dígito de verificación ("900123456-8"). */
export const isValidDocumentNumber = (type, number) => (type === "NIT" ? isValidNit(number) : Boolean(DOCUMENT_FORMATS[type]?.test(number)));

/** Consentimiento vigente: el más reciente sin revocar, o null. `consents` viene del más nuevo al más viejo. */
export const currentConsent = (consents) => (consents ?? []).find((consent) => !consent.dco_revoked_at) ?? null;
