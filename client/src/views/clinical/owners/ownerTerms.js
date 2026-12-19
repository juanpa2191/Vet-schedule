// Textos de los valores fijos de propietarios y consentimientos (ADR-0007). Los códigos los valida el servidor.
export const DOCUMENT_TYPE_OPTIONS = [
  { value: 'CC', label: 'Cédula de ciudadanía' },
  { value: 'NIT', label: 'NIT' },
  { value: 'CE', label: 'Cédula de extranjería' },
  { value: 'PAS', label: 'Pasaporte' },
  { value: 'TI', label: 'Tarjeta de identidad' },
  { value: 'OTHER', label: 'Otro' }
];

export const CONSENT_METHOD_OPTIONS = [
  { value: 'PAPER_SIGNED', label: 'Formato en papel firmado' },
  { value: 'DIGITAL_FORM', label: 'Formulario digital' },
  { value: 'VERBAL_RECORDED', label: 'Verbal, grabado' }
];

const CHANNEL_LABELS = { email: 'correo', sms: 'SMS', whatsapp: 'WhatsApp' };

/** "correo y WhatsApp", "ningún canal" o "revocado". */
export const consentSummary = (consent) => {
  if (!consent) return 'Sin consentimiento vigente';
  const channels = Object.entries(consent.channels ?? {})
    .filter(([, on]) => on)
    .map(([key]) => CHANNEL_LABELS[key]);
  if (channels.length === 0) return 'Vigente, sin canales de contacto';
  const list = channels.length > 1 ? `${channels.slice(0, -1).join(', ')} y ${channels.at(-1)}` : channels[0];
  return `Vigente: ${list}`;
};

export const methodLabel = (method) => CONSENT_METHOD_OPTIONS.find((option) => option.value === method)?.label ?? method;
