// Reglas puras de la configuración de facturación (ADR-0017, decisiones 9, 10 y 14), sin BD.

/** Modo de documento de la clínica (ck_billing_settings_mode). */
export const DOC_MODES = Object.freeze({ INTERNAL: "INTERNAL", ELECTRONIC: "ELECTRONIC" });

export const PERSON_TYPES = Object.freeze(["NATURAL", "LEGAL"]);

/** Responsabilidades fiscales del RUT que pide la factura electrónica (lista fija de la DIAN). */
export const TAX_RESPONSIBILITIES = Object.freeze({
  "O-13": "Gran contribuyente",
  "O-15": "Autorretenedor",
  "O-23": "Agente de retención en el impuesto sobre las ventas",
  "O-47": "Régimen simple de tributación",
  "R-99-PN": "No aplica (otros)",
});

/** Tipos de numeración (ck_invoice_resolutions_doc_type). */
export const RESOLUTION_TYPES = Object.freeze({
  RECEIPT: "RECEIPT",
  INTERNAL_CREDIT_NOTE: "INTERNAL_CREDIT_NOTE",
  INVOICE: "INVOICE",
  CREDIT_NOTE: "CREDIT_NOTE",
});

/** Las que registra el Administrador con los datos de la DIAN; las internas las crea el sistema. */
export const ELECTRONIC_RESOLUTION_TYPES = Object.freeze([RESOLUTION_TYPES.INVOICE, RESOLUTION_TYPES.CREDIT_NOTE]);

/** Numeraciones internas de cada clínica: recibos de caja (RC) y notas crédito internas (NC). */
export const INTERNAL_RESOLUTIONS = Object.freeze([
  { type: RESOLUTION_TYPES.RECEIPT, prefix: "RC" },
  { type: RESOLUTION_TYPES.INTERNAL_CREDIT_NOTE, prefix: "NC" },
]);
export const INTERNAL_RANGE_TO = 999_999_999;

/** Tipo de numeración del documento de una venta y de su nota crédito según el modo. */
export const saleResolutionType = (mode) => (mode === DOC_MODES.ELECTRONIC ? RESOLUTION_TYPES.INVOICE : RESOLUTION_TYPES.RECEIPT);
export const creditNoteResolutionType = (saleDocType) =>
  saleDocType === "INVOICE" ? RESOLUTION_TYPES.CREDIT_NOTE : RESOLUTION_TYPES.INTERNAL_CREDIT_NOTE;

/** "RC-15", "FE1001" → prefijo y número para mostrar ("FE-1001"). */
export const documentLabel = (prefix, number) => (prefix && number ? `${prefix}-${number}` : null);

/** Lista "O-13,R-99-PN" ↔ arreglo; ignora códigos desconocidos. */
export const responsibilitiesToText = (codes) => {
  const valid = [...new Set((codes ?? []).filter((code) => TAX_RESPONSIBILITIES[code]))];
  return valid.length ? valid.join(",") : null;
};
export const responsibilitiesFromText = (text) => (text ? text.split(",").filter((code) => TAX_RESPONSIBILITIES[code]) : []);

/** Lo que falta en los datos fiscales para pasar al modo electrónico (etiquetas para el mensaje). */
export const missingFiscalData = (settings) => {
  const missing = [];
  if (!settings.bst_legal_name) missing.push("la razón social");
  if (!settings.bst_person_type) missing.push("el tipo de persona");
  if (!settings.bst_tax_responsibilities) missing.push("las responsabilidades fiscales");
  if (!settings.mun_id) missing.push("el municipio");
  if (!settings.bst_address) missing.push("la dirección");
  if (!settings.bst_email) missing.push("el correo de facturación");
  if (!settings.bst_provider) missing.push("el proveedor");
  return missing;
};

/** ¿La resolución está vigente el día `today` ("AAAA-MM-DD")? Las internas no tienen vigencia. */
export const isResolutionValidOn = (resolution, today) => {
  const from = textDate(resolution.irs_valid_from);
  const to = textDate(resolution.irs_valid_to);
  return (!from || from <= today) && (!to || to >= today);
};

const textDate = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : (value ?? null));

/** Siguiente número: el mayor usado + 1, o el inicio del rango. null si el rango se agotó. */
export const nextInRange = (resolution, maxUsed) => {
  const next = Math.max(Number(resolution.irs_from) - 1, Number(maxUsed ?? 0)) + 1;
  return next <= Number(resolution.irs_to) ? next : null;
};

const DAY_MS = 86_400_000;

/**
 * Avisos de una resolución (decisión 10): quedan menos del 10 % del rango o menos de 30 días de
 * vigencia. `nextNumber` es el siguiente por usar (o null si se agotó).
 */
export const resolutionWarnings = (resolution, nextNumber, today) => {
  const warnings = [];
  const from = Number(resolution.irs_from);
  const to = Number(resolution.irs_to);
  const remaining = nextNumber === null ? 0 : to - nextNumber + 1;
  if (remaining === 0) warnings.push("El rango de numeración se agotó.");
  else if (remaining < Math.ceil((to - from + 1) * 0.1)) warnings.push(`Quedan ${remaining} números del rango.`);
  const validTo = textDate(resolution.irs_valid_to);
  if (validTo) {
    const days = Math.round((Date.parse(`${validTo}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
    if (days < 0) warnings.push("La resolución está vencida.");
    else if (days < 30) warnings.push(`La resolución vence en ${days} días.`);
  }
  return warnings;
};

/** ¿Se cruzan dos rangos del mismo prefijo? */
export const rangesOverlap = (a, b) => a.prefix === b.prefix && Number(a.from) <= Number(b.to) && Number(b.from) <= Number(a.to);
