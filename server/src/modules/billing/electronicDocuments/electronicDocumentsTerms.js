// Reglas puras de los documentos electrónicos (ADR-0017, decisiones 11 y 12), sin BD: estados, cuándo
// se puede reenviar y el documento que recibe el adaptador del proveedor.

export const DOC_STATUSES = Object.freeze({ PENDING: "PENDING", ACCEPTED: "ACCEPTED", REJECTED: "REJECTED", SEND_ERROR: "SEND_ERROR" });
export const DOC_TYPES = Object.freeze({ INVOICE: "INVOICE", CREDIT_NOTE: "CREDIT_NOTE" });

/** Un intento en curso se respeta este tiempo antes de que otro lo reemplace (reintento y "Reenviar"). */
export const CLAIM_SECONDS = 60;
/** La tarea programada reintenta lo pendiente o fallido con más de estos minutos, hasta este número de intentos. */
export const RETRY_AFTER_MINUTES = 5;
export const MAX_AUTOMATIC_ATTEMPTS = 20;

/** ¿Se puede enviar ahora? Aceptado nunca; rechazado solo a mano (después de corregir); otro intento reciente, no. */
export const canDispatch = (doc, { manual, now = new Date() }) => {
  if (doc.edc_status === DOC_STATUSES.ACCEPTED) return false;
  if (doc.edc_status === DOC_STATUSES.REJECTED && !manual) return false;
  if (doc.edc_last_attempt_at && now.getTime() - new Date(doc.edc_last_attempt_at).getTime() < CLAIM_SECONDS * 1000) return false;
  return true;
};

/** Mensajes del proveedor como texto corto para guardar (edc_messages, 2000 caracteres). */
export const messagesText = (messages) => {
  const text = (Array.isArray(messages) ? messages : [messages]).filter(Boolean).map(String).join(" | ");
  return text ? text.slice(0, 2000) : null;
};

/** Código de documento de la DIAN para el comprador (el adaptador lo traduce al formato del proveedor). */
export const DIAN_DOCUMENT_CODES = Object.freeze({ CC: "13", NIT: "31", CE: "22", PAS: "41", TI: "12" });

/** Comprador genérico de la DIAN para el consumidor final (el adaptador lo traduce si su API lo pide distinto). */
export const FINAL_CONSUMER = Object.freeze({ documentType: "13", documentNumber: "222222222222", name: "Consumidor final" });

/**
 * Documento que recibe el adaptador: emisor, comprador, líneas y totales ya calculados (texto canónico).
 * `data`: { type, number, issuedAt, settings, clinic, municipality, buyer, lines, totals, reference }.
 */
export const buildDocument = ({ type, number, issuedAt, settings, clinic, municipality, buyer, lines, totals, reference, concept, reason }) => ({
  type,
  number,
  issuedAt: new Date(issuedAt).toISOString(),
  issuer: {
    taxId: clinic.cli_tax_id,
    legalName: settings.bst_legal_name ?? clinic.cli_name,
    tradeName: clinic.cli_name,
    personType: settings.bst_person_type,
    vatResponsible: Boolean(settings.bst_vat_responsible),
    taxResponsibilities: settings.bst_tax_responsibilities ? settings.bst_tax_responsibilities.split(",") : [],
    municipalityCode: municipality?.mun_code ?? null,
    address: settings.bst_address,
    email: settings.bst_email,
    phone: clinic.cli_phone,
  },
  buyer: buyer
    ? {
        documentType: DIAN_DOCUMENT_CODES[buyer.own_document_type] ?? null,
        documentNumber: buyer.own_document_number,
        name: buyer.own_name,
        personType: buyer.own_person_type,
        email: buyer.own_email,
        phone: buyer.own_mobile,
        address: buyer.own_address,
        municipalityCode: buyer.tbl_municipalities?.mun_code ?? null,
      }
    : { ...FINAL_CONSUMER },
  lines,
  totals,
  ...(reference ? { reference } : {}),
  ...(concept ? { concept, reason } : {}),
});
