// Reglas puras de los recordatorios al propietario (ADR-0018), sin BD: tipos y estados, validación de la
// configuración, ventana de envío, canal según el consentimiento (Ley 1581) y textos fijos con variables.

export const REMINDER_TYPES = Object.freeze({ APPOINTMENT: "APPOINTMENT", VACCINE_DUE: "VACCINE_DUE", DEWORMING_DUE: "DEWORMING_DUE" });
export const REMINDER_STATES = Object.freeze({ PENDING: "PENDING", SENT: "SENT", FAILED: "FAILED", SKIPPED: "SKIPPED", CANCELLED: "CANCELLED" });
export const CHANNELS = Object.freeze({ EMAIL: "EMAIL", WHATSAPP: "WHATSAPP" });
export const CHANNEL_LABELS = Object.freeze({ EMAIL: "correo", WHATSAPP: "WhatsApp" });

/** Intentos antes de dar un aviso por fallido (decisión 7). */
export const MAX_ATTEMPTS = 3;
/** Una cita que empieza en menos de esto ya no recibe aviso (decisión 2). */
export const MIN_LEAD_MINUTES = 120;
/** Avisos que una corrida envía por clínica, como máximo. */
export const DISPATCH_BATCH = 200;

export const SETTINGS_LIMITS = Object.freeze({ hours: [2, 72], days: [1, 30], windowFrom: "06:00", windowTo: "22:00" });

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,
  emailEnabled: false,
  whatsappEnabled: false,
  preferredChannel: null,
  appointmentHours: 24,
  vaccineDays: 7,
  windowStart: "08:00",
  windowEnd: "20:00",
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutesOf = (hhmm) => {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return hours * 60 + minutes;
};

const inRange = (value, [min, max]) => Number.isInteger(value) && value >= min && value <= max;

/** Primer problema de la configuración, o null (ADR-0018, "Validaciones"). */
export const settingsProblem = (settings) => {
  const [minHours, maxHours] = SETTINGS_LIMITS.hours;
  const [minDays, maxDays] = SETTINGS_LIMITS.days;
  if (!inRange(settings.appointmentHours, SETTINGS_LIMITS.hours)) return `El aviso de la cita sale de ${minHours} a ${maxHours} horas antes.`;
  if (!inRange(settings.vaccineDays, SETTINGS_LIMITS.days)) return `El aviso de la vacuna sale de ${minDays} a ${maxDays} días antes.`;
  if (!TIME.test(settings.windowStart ?? "") || !TIME.test(settings.windowEnd ?? "")) return "Las horas de la ventana de envío van en formato HH:MM.";
  if (settings.windowStart < SETTINGS_LIMITS.windowFrom || settings.windowEnd > SETTINGS_LIMITS.windowTo || settings.windowStart >= settings.windowEnd) {
    return "La ventana de envío va entre las 6:00 y las 22:00, y empieza antes de terminar.";
  }
  const enabledChannels = enabledChannelsOf(settings);
  if (settings.preferredChannel && !enabledChannels.includes(settings.preferredChannel)) return "El canal preferido debe estar entre los activos.";
  if (settings.enabled && enabledChannels.length === 0) return "Activa al menos un canal antes de encender los recordatorios.";
  if (settings.enabled && !settings.preferredChannel) return "Elige el canal preferido.";
  return null;
};

/** Canales que la clínica tiene activos, en orden fijo. */
export const enabledChannelsOf = (settings) =>
  [settings.emailEnabled && CHANNELS.EMAIL, settings.whatsappEnabled && CHANNELS.WHATSAPP].filter(Boolean);

/** ¿La hora local (minutos del día) está dentro de la ventana de envío? */
export const isWithinWindow = (localMinutes, { windowStart, windowEnd }) => localMinutes >= minutesOf(windowStart) && localMinutes < minutesOf(windowEnd);

/** Cuándo sale el aviso de una cita: `hours` antes del inicio, o ya si se agendó con menos anticipación. */
export const appointmentScheduleAt = (start, hours, now) => {
  const due = new Date(new Date(start).getTime() - hours * 60 * 60 * 1000);
  return due > now ? due : now;
};

/** ¿Todavía tiene sentido avisar una cita que empieza en `start`? */
export const appointmentStillUseful = (start, now) => new Date(start).getTime() - now.getTime() >= MIN_LEAD_MINUTES * 60 * 1000;

/**
 * Canal y destino del aviso (decisiones 3 y 4): el preferido si el propietario lo autorizó y hay dato de
 * contacto; si no, el otro activo y autorizado. Sin consentimiento vigente, sin canal o sin contacto,
 * devuelve el motivo por el que no se envía.
 */
export const pickChannel = ({ settings, consent, owner }) => {
  if (!consent) return { reason: "El propietario no tiene autorización de datos vigente." };
  if (consent.revokedAt) return { reason: "El propietario revocó la autorización de datos." };
  const order = [settings.preferredChannel, ...enabledChannelsOf(settings)].filter((channel, index, list) => channel && list.indexOf(channel) === index);
  const authorized = order.filter((channel) => enabledChannelsOf(settings).includes(channel) && (channel === CHANNELS.EMAIL ? consent.email : consent.whatsapp));
  if (authorized.length === 0) return { reason: "El propietario no autorizó ningún canal que la clínica usa." };
  for (const channel of authorized) {
    const destination = channel === CHANNELS.EMAIL ? owner.email : owner.mobile;
    if (destination) return { channel, destination };
  }
  return { reason: "El propietario no tiene correo registrado." };
};

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "lunes 28 de diciembre" desde "AAAA-MM-DD". */
export const longDate = (dateOnly) => {
  const date = new Date(`${dateOnly}T12:00:00.000Z`);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`;
};

/** "9:30 a. m." desde minutos del día. */
export const clockLabel = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const suffix = hours < 12 ? "a. m." : "p. m.";
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return `${twelve}:${String(minutes % 60).padStart(2, "0")} ${suffix}`;
};

const CLOSING = "Si no quieres recibir estos mensajes, avísale a la clínica.";
const APPOINTMENT_KIND = Object.freeze({ CONSULTATION: "consulta", CONTROL: "control", VACCINATION: "vacunación", DEWORMING: "desparasitación" });

/**
 * Texto del aviso (decisión 5): fijo, con variables, sin datos clínicos. `vars`: clinicName, clinicPhone,
 * ownerName, petName y, según el tipo, date ("AAAA-MM-DD"), minutes (hora local), vetName, kind o vaccine
 * (la desparasitación solo lleva la fecha).
 */
export const buildMessage = (type, vars) => {
  const greeting = vars.ownerName ? `Hola, ${vars.ownerName}.` : "Hola.";
  if (type === REMINDER_TYPES.APPOINTMENT) {
    const kind = APPOINTMENT_KIND[vars.kind] ?? "cita";
    const vet = vars.vetName ? ` con ${vars.vetName}` : "";
    return {
      subject: `Recordatorio: cita de ${vars.petName} en ${vars.clinicName}`,
      text: `${greeting} ${vars.clinicName} te recuerda la cita de ${kind} de ${vars.petName} el ${longDate(vars.date)} a las ${clockLabel(vars.minutes)}${vet}. Si necesitas cambiarla, llama al ${vars.clinicPhone}. ${CLOSING}`,
    };
  }
  if (type === REMINDER_TYPES.VACCINE_DUE) {
    return {
      subject: `Recordatorio: vacuna de ${vars.petName} en ${vars.clinicName}`,
      text: `${greeting} ${vars.clinicName} te recuerda que la próxima dosis de ${vars.vaccine} de ${vars.petName} es el ${longDate(vars.date)}. Para agendarla, llama al ${vars.clinicPhone}. ${CLOSING}`,
    };
  }
  if (type === REMINDER_TYPES.DEWORMING_DUE) {
    // Sin el producto ni el tipo (ADR-0021, "Seguridad"): solo la mascota y la fecha.
    return {
      subject: `Recordatorio: desparasitación de ${vars.petName} en ${vars.clinicName}`,
      text: `${greeting} ${vars.clinicName} te recuerda que a ${vars.petName} le toca la desparasitación el ${longDate(vars.date)}. Para agendarla, llama al ${vars.clinicPhone}. ${CLOSING}`,
    };
  }
  return {
    subject: `Prueba de recordatorios de ${vars.clinicName}`,
    text: `Mensaje de prueba de ${vars.clinicName}: así llegarán los recordatorios de citas y vacunas a los propietarios.`,
  };
};

/** Error corto para guardar en el aviso. */
export const shortError = (message) => String(message ?? "Error desconocido.").slice(0, 300);
