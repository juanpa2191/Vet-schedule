// Recordatorios al propietario (ADR-0018): configuración por clínica, creación de los avisos que vencen,
// envío después del commit por el canal que el propietario autorizó, listado, reenviar y no enviar. La
// tarea reminders-dispatch llama a runClinicReminders por clínica dentro de su alcance (ADR-0015); la
// agenda cancela el aviso pendiente de una cita que cambió en su propia transacción.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { dateRangeFilter, filtersWhere, paginate } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { addDaysToDateOnly, dateOnlyToDate, toDateOnly, zonedParts } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { decryptSecret, encryptSecret, MESSAGING_KEY } from "../../../common/utils/secrets.utils.js";
import { isUniqueViolation } from "../../../common/utils/dbErrors.utils.js";
import { activeWhatsappAccount, recordReminderMessage, toProviderAccount } from "../conversations/conversationsIngest.service.js";
import { acceptedState, MESSAGE_STATES, REMINDER_TEMPLATE_NAMES } from "../conversations/conversationsTerms.js";
import { whatsappProviderFor } from "../conversations/whatsappProviders.js";
import { channelProviderFor, channelProviderOptions } from "./channels.js";
import { SIMULATED } from "./simulatedChannel.js";
import {
  appointmentScheduleAt,
  appointmentStillUseful,
  buildMessage,
  CHANNELS,
  DEFAULT_SETTINGS,
  DISPATCH_BATCH,
  enabledChannelsOf,
  isWithinWindow,
  MAX_ATTEMPTS,
  MIN_LEAD_MINUTES,
  pickChannel,
  REMINDER_STATES,
  REMINDER_TYPES,
  settingsProblem,
  shortError,
} from "./remindersTerms.js";

const { PENDING, SENT, FAILED, SKIPPED, CANCELLED } = REMINDER_STATES;
const ACTIVE_APPOINTMENT_STATES = Object.freeze(["SCHEDULED", "CONFIRMED"]);
const NOT_FOUND = "No se encontró el recordatorio.";
const HOUR_MS = 60 * 60 * 1000;

// ---------------------------------------------------------------------------------------------
// Configuración (decisión 10).
// ---------------------------------------------------------------------------------------------

const timeText = (value) => (value ? new Date(value).toISOString().slice(11, 16) : null);
const timeColumn = (hhmm) => new Date(`1970-01-01T${hhmm}:00.000Z`);

const settingsFromRow = (row) =>
  row
    ? {
        enabled: Boolean(row.rst_enabled),
        emailEnabled: Boolean(row.rst_email_enabled),
        whatsappEnabled: Boolean(row.rst_whatsapp_enabled),
        preferredChannel: row.rst_preferred_channel,
        appointmentHours: row.rst_appointment_hours,
        vaccineDays: row.rst_vaccine_days,
        windowStart: timeText(row.rst_window_start),
        windowEnd: timeText(row.rst_window_end),
        provider: row.rst_provider,
        hasCredentials: Boolean(row.rst_credentials_enc),
        testedAt: row.rst_tested_at,
      }
    : { ...DEFAULT_SETTINGS, provider: SIMULATED, hasCredentials: false, testedAt: null };

const loadSettingsRow = (db, ctx) => db.tbl_reminder_settings.findFirst({ where: { cli_id: ctx.cliId } });

/** Configuración de la clínica, sin credenciales (nunca vuelven a la pantalla). */
export const getReminderSettings = async (ctx) => {
  const [row, clinic] = await Promise.all([
    loadSettingsRow(prisma, ctx),
    prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_email: true, cli_phone: true } }),
  ]);
  return { ...settingsFromRow(row), providers: channelProviderOptions(), clinicEmail: clinic?.cli_email ?? null, clinicPhone: clinic?.cli_phone ?? null };
};

const AUDITED = Object.freeze(["enabled", "emailEnabled", "whatsappEnabled", "preferredChannel", "appointmentHours", "vaccineDays", "windowStart", "windowEnd", "provider"]);
// Cambiar por dónde o con qué se envía obliga a probar de nuevo antes de activar.
const RETEST_FIELDS = Object.freeze(["emailEnabled", "whatsappEnabled", "provider"]);

const parseCredentials = (credentials) => {
  if (credentials === undefined) return undefined;
  if (credentials === null || credentials === "") return null;
  try {
    const value = typeof credentials === "string" ? JSON.parse(credentials) : credentials;
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("no es un objeto");
    return JSON.stringify(value);
  } catch {
    throw httpError(400, 'Las credenciales van en formato JSON, por ejemplo {"apiKey": "..."}.');
  }
};

/**
 * Guarda la configuración bajo el bloqueo de la clínica. Las credenciales se cifran con
 * MESSAGING_SECRETS_KEY; sin `credentials` se conservan, con null se borran. Activar exige una prueba
 * de envío exitosa después del último cambio de canales, proveedor o credenciales.
 */
export const saveReminderSettings = ({ settings, credentials, ctx }) => {
  const next = {
    enabled: Boolean(settings.enabled),
    emailEnabled: Boolean(settings.emailEnabled),
    whatsappEnabled: Boolean(settings.whatsappEnabled),
    preferredChannel: settings.preferredChannel || null,
    appointmentHours: Number(settings.appointmentHours),
    vaccineDays: Number(settings.vaccineDays),
    windowStart: settings.windowStart,
    windowEnd: settings.windowEnd,
    provider: settings.provider || SIMULATED,
  };
  const problem = settingsProblem(next);
  if (problem) throw httpError(400, problem);
  if (!channelProviderFor(next.provider)) throw httpError(400, "El proveedor de envío no existe.");
  const plainCredentials = parseCredentials(credentials);
  return withLockedTransaction(
    { CLINICA: ctx.cliId },
    async (tx) => {
      const row = await loadSettingsRow(tx, ctx);
      const before = settingsFromRow(row);
      const credentialsChanged = plainCredentials !== undefined && (plainCredentials !== null || Boolean(row?.rst_credentials_enc));
      const retest = credentialsChanged || RETEST_FIELDS.some((field) => before[field] !== next[field]);
      const testedAt = retest ? null : (row?.rst_tested_at ?? null);
      if (next.enabled && !testedAt) throw httpError(400, "Haz una prueba de envío exitosa antes de activar los recordatorios.");
      const data = {
        rst_enabled: next.enabled,
        rst_email_enabled: next.emailEnabled,
        rst_whatsapp_enabled: next.whatsappEnabled,
        rst_preferred_channel: next.preferredChannel,
        rst_appointment_hours: next.appointmentHours,
        rst_vaccine_days: next.vaccineDays,
        rst_window_start: timeColumn(next.windowStart),
        rst_window_end: timeColumn(next.windowEnd),
        rst_provider: next.provider,
        rst_tested_at: testedAt,
        rst_update_by: ctx.useId,
        ...(credentialsChanged
          ? { rst_credentials_enc: plainCredentials === null ? null : encryptSecret(plainCredentials, MESSAGING_KEY), rst_credentials_at: new Date() }
          : {}),
      };
      if (row) await tx.tbl_reminder_settings.update({ where: { rst_id: row.rst_id }, data });
      else await tx.tbl_reminder_settings.create({ data: { rst_id: newId(), cli_id: ctx.cliId, ...data, rst_create_by: ctx.useId } });
      const changes = AUDITED.filter((field) => String(before[field]) !== String(next[field])).map((field) => ({ field, oldValue: before[field] == null ? null : String(before[field]), newValue: next[field] == null ? null : String(next[field]) }));
      if (credentialsChanged) changes.push({ field: "credenciales", oldValue: null, newValue: "cambiadas" });
      if (changes.length) await writeAudit(tx, { entity: AUDIT_ENTITIES.REMINDER_SETTINGS, recordId: ctx.cliId, operation: row ? AUDIT_OPERATIONS.UPDATE : AUDIT_OPERATIONS.CREATE, ctx, changes });
      return { message: "Configuración de recordatorios guardada.", testedAt };
    },
    { idempotent: true }
  );
};

const credentialsOf = (row) => (row?.rst_credentials_enc ? JSON.parse(decryptSecret(row.rst_credentials_enc, MESSAGING_KEY)) : null);

/** Prueba de envío al correo o al teléfono de la clínica con la configuración guardada; si sale, deja la marca. */
export const sendTestReminder = async ({ channel }, ctx) => {
  const row = await loadSettingsRow(prisma, ctx);
  const settings = settingsFromRow(row);
  if (!row || !enabledChannelsOf(settings).includes(channel)) throw httpError(400, "Guarda la configuración con ese canal activo antes de probarlo.");
  const clinic = await prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_name: true, cli_email: true, cli_phone: true } });
  const destination = channel === CHANNELS.EMAIL ? clinic?.cli_email : clinic?.cli_phone;
  if (!destination) throw httpError(400, "La clínica no tiene correo en sus datos: agrégalo en Datos de la clínica para probar este canal.");
  const message = buildMessage("TEST", { clinicName: clinic.cli_name });
  let result;
  try {
    result = await channelProviderFor(settings.provider).send({ channel, to: destination, ...message, reference: `test-${ctx.cliId}` }, credentialsOf(row));
  } catch (err) {
    return { ok: false, message: `La prueba no salió: ${shortError(err.message)}` };
  }
  if (result.status !== "ACCEPTED") return { ok: false, message: `La prueba no salió: ${shortError(result.message)}` };
  await prisma.tbl_reminder_settings.update({ where: { rst_id: row.rst_id }, data: { rst_tested_at: new Date(), rst_update_by: ctx.useId } });
  return { ok: true, message: `Prueba enviada a ${destination}. Ya puedes activar los recordatorios.` };
};

// ---------------------------------------------------------------------------------------------
// Avisos que vencen (decisión 2) y envío (decisiones 3 a 8).
// ---------------------------------------------------------------------------------------------

const reminderRow = (fields, ctx) => ({ rem_id: newId(), cli_id: ctx.cliId, rem_state: PENDING, rem_create_by: ctx.useId ?? null, ...fields });

const dueAppointments = async (tx, settings, now, ctx) => {
  const rows = await tx.tbl_appointments.findMany({
    where: {
      cli_id: ctx.cliId,
      apt_state: { in: ACTIVE_APPOINTMENT_STATES },
      apt_start: { gte: new Date(now.getTime() + MIN_LEAD_MINUTES * 60 * 1000), lte: new Date(now.getTime() + settings.appointmentHours * HOUR_MS) },
    },
    select: { apt_id: true, apt_start: true, pet_id: true, tbl_pets: { select: { own_id: true } } },
    take: 1000,
  });
  return rows.map((row) =>
    reminderRow(
      {
        rem_type: REMINDER_TYPES.APPOINTMENT,
        apt_id: row.apt_id,
        rem_source_id: row.apt_id,
        rem_target_at: row.apt_start,
        own_id: row.tbl_pets.own_id,
        pet_id: row.pet_id,
        rem_scheduled_at: appointmentScheduleAt(row.apt_start, settings.appointmentHours, now),
      },
      ctx
    )
  );
};

const vaccineKey = (row) => row.tbl_vaccinations?.vcn_id ?? `other:${String(row.tbl_vaccinations?.vac_vaccine_other ?? "").trim().toLowerCase()}`;

const VACCINATION_SELECT = Object.freeze({
  clr_id: true,
  pet_id: true,
  clr_attended_at: true,
  tbl_pets: { select: { own_id: true, sta_id: true, pet_deceased_at: true, tbl_owners: { select: { sta_id: true } } } },
  tbl_vaccinations: { select: { vcn_id: true, vac_vaccine_other: true, vac_next_dose_date: true } },
});

/** Próximas dosis de vacunaciones cerradas que vencen en `vaccineDays` días, si ninguna posterior ya las cubrió. */
const dueVaccines = async (tx, settings, now, ctx) => {
  const today = await clinicToday(ctx.cliId, tx);
  const rows = await tx.tbl_clinical_records.findMany({
    where: {
      cli_id: ctx.cliId,
      clr_type: "VACCINATION",
      clr_state: "CLOSED",
      tbl_vaccinations: { is: { vac_next_dose_date: { gte: dateOnlyToDate(today), lte: dateOnlyToDate(addDaysToDateOnly(today, settings.vaccineDays)) } } },
    },
    select: VACCINATION_SELECT,
    take: 1000,
  });
  if (rows.length === 0) return [];
  const later = await tx.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, clr_type: "VACCINATION", clr_state: "CLOSED", pet_id: { in: [...new Set(rows.map((row) => row.pet_id))] } },
    select: VACCINATION_SELECT,
  });
  return rows
    .filter((row) => row.tbl_pets.sta_id === ACTIVE_STATUS && !row.tbl_pets.pet_deceased_at && row.tbl_pets.tbl_owners?.sta_id === ACTIVE_STATUS)
    .filter((row) => !later.some((other) => other.pet_id === row.pet_id && other.clr_id !== row.clr_id && vaccineKey(other) === vaccineKey(row) && other.clr_attended_at > row.clr_attended_at))
    .map((row) =>
      reminderRow(
        {
          rem_type: REMINDER_TYPES.VACCINE_DUE,
          clr_id: row.clr_id,
          rem_source_id: row.clr_id,
          rem_target_at: row.tbl_vaccinations.vac_next_dose_date,
          own_id: row.tbl_pets.own_id,
          pet_id: row.pet_id,
          rem_scheduled_at: now,
        },
        ctx
      )
    );
};

const DEWORMING_SELECT = Object.freeze({
  clr_id: true,
  pet_id: true,
  clr_attended_at: true,
  tbl_pets: { select: { own_id: true, sta_id: true, pet_deceased_at: true, tbl_owners: { select: { sta_id: true } } } },
  tbl_dewormings: { select: { dwm_type: true, dwm_next_date: true } },
});

/** Clases que cubre una desparasitación: la de ambos tipos, la interna y la externa. */
const dewormingKinds = (type) => (type === "BOTH" ? ["INTERNAL", "EXTERNAL"] : [type]);

/**
 * Próximas desparasitaciones cerradas que vencen en los mismos días que las vacunas (ADR-0021, decisión 6),
 * si ninguna posterior cerrada de la mascota ya cubrió cada tipo que tocaba.
 */
const dueDewormings = async (tx, settings, now, ctx) => {
  const today = await clinicToday(ctx.cliId, tx);
  const rows = await tx.tbl_clinical_records.findMany({
    where: {
      cli_id: ctx.cliId,
      clr_type: "DEWORMING",
      clr_state: "CLOSED",
      tbl_dewormings: { is: { dwm_next_date: { gte: dateOnlyToDate(today), lte: dateOnlyToDate(addDaysToDateOnly(today, settings.vaccineDays)) } } },
    },
    select: DEWORMING_SELECT,
    take: 1000,
  });
  if (!rows?.length) return [];
  const later = await tx.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, clr_type: "DEWORMING", clr_state: "CLOSED", pet_id: { in: [...new Set(rows.map((row) => row.pet_id))] } },
    select: DEWORMING_SELECT,
  });
  const coveredLater = (row) =>
    dewormingKinds(row.tbl_dewormings.dwm_type).every((kind) =>
      later.some(
        (other) => other.pet_id === row.pet_id && other.clr_id !== row.clr_id && other.clr_attended_at > row.clr_attended_at && dewormingKinds(other.tbl_dewormings?.dwm_type).includes(kind)
      )
    );
  return rows
    .filter((row) => row.tbl_pets.sta_id === ACTIVE_STATUS && !row.tbl_pets.pet_deceased_at && row.tbl_pets.tbl_owners?.sta_id === ACTIVE_STATUS)
    .filter((row) => !coveredLater(row))
    .map((row) =>
      reminderRow(
        {
          rem_type: REMINDER_TYPES.DEWORMING_DUE,
          clr_id: row.clr_id,
          rem_source_id: row.clr_id,
          rem_target_at: row.tbl_dewormings.dwm_next_date,
          own_id: row.tbl_pets.own_id,
          pet_id: row.pet_id,
          rem_scheduled_at: now,
        },
        ctx
      )
    );
};

/** Crea en una transacción los avisos vencidos que no existen; el UNIQUE descarta los repetidos (DOM-28). */
export const createDueReminders = (settings, now, ctx) =>
  withTransaction(async (tx) => {
    const rows = [
      ...(await dueAppointments(tx, settings, now, ctx)),
      ...(await dueVaccines(tx, settings, now, ctx)),
      ...(await dueDewormings(tx, settings, now, ctx)),
    ];
    if (rows.length === 0) return 0;
    const { count } = await tx.tbl_reminders.createMany({ data: rows, skipDuplicates: true });
    return count;
  });

const SEND_SELECT = Object.freeze({
  rem_id: true,
  rem_type: true,
  rem_target_at: true,
  rem_attempts: true,
  apt_id: true,
  clr_id: true,
  own_id: true,
  pet_id: true,
  tbl_owners: { select: { own_name: true, own_email: true, own_mobile: true, sta_id: true } },
  tbl_pets: { select: { pet_name: true, sta_id: true, pet_deceased_at: true } },
  tbl_appointments: { select: { apt_state: true, apt_start: true, apt_type: true, vet_user: USER_NAME_SELECT } },
  tbl_clinical_records: {
    select: {
      clr_state: true,
      tbl_vaccinations: { select: { vac_vaccine_other: true, vac_next_dose_date: true, tbl_vaccines: { select: { vcn_name: true } } } },
      tbl_dewormings: { select: { dwm_next_date: true } },
    },
  },
});

/** Motivo por el que un aviso ya no aplica (la cita cambió, la vacuna se anuló, la mascota falleció), o null. */
const stalenessOf = (reminder, now) => {
  if (reminder.tbl_pets.sta_id !== ACTIVE_STATUS || reminder.tbl_pets.pet_deceased_at) return { state: SKIPPED, reason: "La mascota ya no está activa." };
  if (reminder.tbl_owners.sta_id !== ACTIVE_STATUS) return { state: SKIPPED, reason: "El propietario está inactivo." };
  if (reminder.rem_type === REMINDER_TYPES.APPOINTMENT) {
    const apt = reminder.tbl_appointments;
    if (!apt || !ACTIVE_APPOINTMENT_STATES.includes(apt.apt_state) || new Date(apt.apt_start).getTime() !== new Date(reminder.rem_target_at).getTime()) {
      return { state: CANCELLED, reason: "La cita cambió o se canceló." };
    }
    if (!appointmentStillUseful(apt.apt_start, now)) return { state: SKIPPED, reason: "La cita empieza en menos de 2 horas." };
    return null;
  }
  if (reminder.tbl_clinical_records?.clr_state !== "CLOSED") {
    return { state: SKIPPED, reason: reminder.rem_type === REMINDER_TYPES.DEWORMING_DUE ? "La desparasitación ya no está cerrada." : "La vacunación ya no está cerrada." };
  }
  return null;
};

/** Consentimiento vigente (el último) del propietario; lo usa también la plantilla de la bandeja (ADR-0023). */
export const latestConsent = async (ownId) => {
  const row = await prisma.tbl_data_consents.findFirst({
    where: { own_id: ownId },
    orderBy: [{ dco_create_at: "desc" }, { dco_id: "desc" }],
    select: { dco_channel_email: true, dco_channel_whatsapp: true, dco_revoked_at: true },
  });
  return row && { email: Boolean(row.dco_channel_email), whatsapp: Boolean(row.dco_channel_whatsapp), revokedAt: row.dco_revoked_at };
};

const messageFor = (reminder, clinic, timezone) => {
  const base = { clinicName: clinic.cli_name, clinicPhone: clinic.cli_phone, ownerName: reminder.tbl_owners.own_name, petName: reminder.tbl_pets.pet_name };
  if (reminder.rem_type === REMINDER_TYPES.APPOINTMENT) {
    const { date, minutes } = zonedParts(new Date(reminder.tbl_appointments.apt_start), timezone);
    return buildMessage(reminder.rem_type, { ...base, date, minutes, kind: reminder.tbl_appointments.apt_type, vetName: userFullName(reminder.tbl_appointments.vet_user) });
  }
  if (reminder.rem_type === REMINDER_TYPES.DEWORMING_DUE) {
    return buildMessage(reminder.rem_type, { ...base, date: toDateOnly(reminder.tbl_clinical_records.tbl_dewormings.dwm_next_date) });
  }
  const vaccination = reminder.tbl_clinical_records.tbl_vaccinations;
  return buildMessage(reminder.rem_type, { ...base, date: toDateOnly(vaccination.vac_next_dose_date), vaccine: vaccination.tbl_vaccines?.vcn_name ?? vaccination.vac_vaccine_other ?? "la vacuna" });
};

/** Cierra un aviso solo si sigue PENDING (un envío y un "No enviar" a la vez: gana uno). */
const finish = (remId, data, ctx, client = prisma) =>
  client.tbl_reminders.updateMany({ where: { rem_id: remId, cli_id: ctx.cliId, rem_state: PENDING }, data: { ...data, rem_update_by: ctx.useId ?? null } });

/**
 * Por la cuenta de WhatsApp de la clínica (ADR-0023, decisión 2; ficha 13.14): el aviso sale por el puerto
 * de WhatsApp de la bandeja con la plantilla del tipo y su texto ya armado, después del commit como los
 * demás (decisión 8). El resultado se guarda en una transacción: el aviso (condicionado a PENDING) y el
 * mensaje saliente TEMPLATE con `rem_id` en la conversación del celular del propietario. El mensaje se
 * guarda aunque el aviso ya no esté PENDING (salió). Una falla pasajera no deja mensaje: el aviso sigue
 * PENDING y el reintento lo manda de nuevo; al tercer intento queda FAILED con su mensaje fallido.
 */
const sendByClinicWhatsapp = async (reminder, { account, destination, text, common, attempts }, ctx) => {
  const cmsId = newId();
  let reminderData;
  let messageData = null;
  let state;
  try {
    const provider = whatsappProviderFor(account.wac_provider);
    if (!provider) throw new Error("El proveedor de WhatsApp no está disponible.");
    const result = await provider.send(
      { cmsId, to: destination, type: "TEMPLATE", text, template: { name: REMINDER_TEMPLATE_NAMES[reminder.rem_type], text } },
      toProviderAccount(account)
    );
    if (result?.status === "ACCEPTED" && result.providerId) {
      state = SENT;
      reminderData = { ...common, rem_state: SENT, rem_provider_ref: String(result.providerId).slice(0, 128), rem_sent_at: new Date(), rem_last_error: null };
      messageData = { state: acceptedState(result), providerId: result.providerId };
    } else {
      state = FAILED;
      const error = shortError(result?.message ?? "WhatsApp rechazó el mensaje.");
      reminderData = { ...common, rem_state: FAILED, rem_last_error: error };
      messageData = { state: MESSAGE_STATES.FAILED, error };
    }
  } catch (err) {
    state = attempts >= MAX_ATTEMPTS ? FAILED : PENDING;
    reminderData = { ...common, rem_state: state, rem_last_error: shortError(err.message) };
    if (state === FAILED) messageData = { state: MESSAGE_STATES.FAILED, error: shortError(err.message) };
  }
  const save = () =>
    withTransaction(
      async (tx) => {
        if (messageData) {
          await recordReminderMessage(tx, { cmsId, contact: destination, ownId: reminder.own_id, petId: reminder.pet_id, remId: reminder.rem_id, text, ...messageData }, ctx);
        }
        await finish(reminder.rem_id, reminderData, ctx, tx);
      },
      { idempotent: true }
    );
  try {
    await save();
  } catch (err) {
    // Dos escrituras crearon a la vez la conversación del mismo celular (UNIQUE cli_id + contacto): la
    // segunda vuelta ya la encuentra.
    if (!isUniqueViolation(err)) throw err;
    await save();
  }
  return state;
};

/** Envía un aviso pendiente y guarda el resultado. Devuelve el estado final o PENDING si se reintentará. */
const sendOne = async (reminder, { settings, row, clinic, timezone, now, whatsappAccount }, ctx) => {
  const stale = stalenessOf(reminder, now);
  if (stale) {
    await finish(reminder.rem_id, { rem_state: stale.state, rem_reason: stale.reason }, ctx);
    return stale.state;
  }
  const choice = pickChannel({ settings, consent: await latestConsent(reminder.own_id), owner: { email: reminder.tbl_owners.own_email, mobile: reminder.tbl_owners.own_mobile } });
  if (!choice.channel) {
    await finish(reminder.rem_id, { rem_state: SKIPPED, rem_reason: choice.reason }, ctx);
    return SKIPPED;
  }
  const message = messageFor(reminder, clinic, timezone);
  const text = choice.channel === CHANNELS.EMAIL ? `${message.subject}\n\n${message.text}` : message.text;
  const attempts = reminder.rem_attempts + 1;
  const common = { rem_channel: choice.channel, rem_destination: choice.destination, rem_message: text, rem_attempts: attempts };
  if (choice.channel === CHANNELS.WHATSAPP && whatsappAccount) {
    return sendByClinicWhatsapp(reminder, { account: whatsappAccount, destination: choice.destination, text, common, attempts }, ctx);
  }
  try {
    const result = await channelProviderFor(settings.provider).send({ channel: choice.channel, to: choice.destination, ...message, reference: reminder.rem_id }, credentialsOf(row));
    if (result.status === "ACCEPTED") {
      await finish(reminder.rem_id, { ...common, rem_state: SENT, rem_provider_ref: result.providerRef ?? null, rem_sent_at: new Date(), rem_last_error: null }, ctx);
      return SENT;
    }
    await finish(reminder.rem_id, { ...common, rem_state: FAILED, rem_last_error: shortError(result.message) }, ctx);
    return FAILED;
  } catch (err) {
    const state = attempts >= MAX_ATTEMPTS ? FAILED : PENDING;
    await finish(reminder.rem_id, { ...common, rem_state: state, rem_last_error: shortError(err.message) }, ctx);
    return state;
  }
};

/** Envía, después del commit y dentro de la ventana de la clínica, los avisos pendientes vencidos. */
export const dispatchDueReminders = async (settings, row, now, ctx) => {
  const clinic = await prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_name: true, cli_phone: true, cli_timezone: true } });
  const timezone = clinic?.cli_timezone ?? "UTC";
  const counts = { [SENT]: 0, [FAILED]: 0, [SKIPPED]: 0, [CANCELLED]: 0, [PENDING]: 0 };
  if (!isWithinWindow(zonedParts(now, timezone).minutes, settings)) return counts;
  const due = await prisma.tbl_reminders.findMany({
    where: { cli_id: ctx.cliId, rem_state: PENDING, rem_scheduled_at: { lte: now } },
    select: SEND_SELECT,
    orderBy: [{ rem_scheduled_at: "asc" }, { rem_id: "asc" }],
    take: DISPATCH_BATCH,
  });
  // Con la cuenta de WhatsApp de la clínica activa, el canal WhatsApp sale por ella (ADR-0023); sin cuenta
  // o desconectada, por el proveedor de los recordatorios, como siempre.
  const whatsappAccount = due.length ? await activeWhatsappAccount(prisma, ctx) : null;
  for (const reminder of due) {
    const state = await sendOne(reminder, { settings, row, clinic, timezone, now, whatsappAccount }, ctx);
    counts[state] += 1;
  }
  return counts;
};

/** Una corrida para la clínica de `ctx`: crea los avisos que vencen y envía los pendientes. */
export const runClinicReminders = async (ctx, now = new Date()) => {
  const row = await loadSettingsRow(prisma, ctx);
  const settings = settingsFromRow(row);
  if (!settings.enabled) return { created: 0, sent: 0, failed: 0, skipped: 0 };
  const created = await createDueReminders(settings, now, ctx);
  const counts = await dispatchDueReminders(settings, row, now, ctx);
  return { created, sent: counts[SENT], failed: counts[FAILED], skipped: counts[SKIPPED] + counts[CANCELLED] };
};

/** "Revisar ahora" desde la pantalla: la misma corrida de la tarea, para la clínica de la sesión. */
export const runRemindersNow = async (ctx) => {
  const row = await loadSettingsRow(prisma, ctx);
  if (!row?.rst_enabled) throw httpError(400, "Activa los recordatorios antes de revisarlos.");
  const result = await runClinicReminders(ctx);
  return { ...result, message: `Revisión hecha: ${result.created} avisos nuevos, ${result.sent} enviados, ${result.failed} fallidos y ${result.skipped} sin enviar.` };
};

// ---------------------------------------------------------------------------------------------
// Desde la agenda (decisión 2): un aviso pendiente de una cita que cambió se cancela en su transacción.
// ---------------------------------------------------------------------------------------------

export const cancelAppointmentReminders = (tx, aptId, reason, ctx) =>
  tx.tbl_reminders.updateMany({
    where: { cli_id: ctx.cliId, apt_id: aptId, rem_state: PENDING },
    data: { rem_state: CANCELLED, rem_reason: reason, rem_update_by: ctx.useId ?? null },
  });

// ---------------------------------------------------------------------------------------------
// Listado, reenviar y no enviar (decisión 11).
// ---------------------------------------------------------------------------------------------

const LIST_SELECT = Object.freeze({
  rem_id: true,
  rem_type: true,
  rem_state: true,
  rem_channel: true,
  rem_destination: true,
  rem_message: true,
  rem_attempts: true,
  rem_last_error: true,
  rem_reason: true,
  rem_scheduled_at: true,
  rem_sent_at: true,
  rem_target_at: true,
  rem_create_at: true,
  rem_resent_from: true,
  apt_id: true,
  clr_id: true,
  pet_id: true,
  own_id: true,
  tbl_pets: { select: { pet_name: true } },
  tbl_owners: { select: { own_name: true } },
  resend_reminder: { select: { rem_id: true } },
});

const reminderDto = (row) => ({
  remId: row.rem_id,
  type: row.rem_type,
  state: row.rem_state,
  channel: row.rem_channel,
  destination: row.rem_destination,
  message: row.rem_message,
  attempts: row.rem_attempts,
  lastError: row.rem_last_error,
  reason: row.rem_reason,
  scheduledAt: row.rem_scheduled_at,
  sentAt: row.rem_sent_at,
  targetAt: row.rem_target_at,
  createdAt: row.rem_create_at,
  aptId: row.apt_id,
  clrId: row.clr_id,
  petId: row.pet_id,
  petName: row.tbl_pets?.pet_name ?? null,
  ownerName: row.tbl_owners?.own_name ?? null,
  resentFrom: row.rem_resent_from,
  resent: Boolean(row.resend_reminder),
});

export const paginationReminders = async ({ state, type, channel, from, to, first, rows, page, limit }, ctx) => {
  const where = filtersWhere({ cli_id: ctx.cliId }, [state ? { rem_state: state } : null, type ? { rem_type: type } : null, channel ? { rem_channel: channel } : null, dateRangeFilter("rem_scheduled_at", from, to)]);
  const result = await paginate(prisma.tbl_reminders, { where, select: LIST_SELECT, orderBy: [{ rem_scheduled_at: "desc" }, { rem_id: "desc" }] }, { first, rows, page, limit });
  return { ...result, results: result.results.map(reminderDto) };
};

/** Avisos de una cita o de una mascota (los últimos 20), para su detalle y su ficha. */
export const listSourceReminders = async ({ aptId, petId }, ctx) => {
  const where = { cli_id: ctx.cliId, ...(aptId ? { apt_id: aptId } : { pet_id: petId }) };
  const rows = await prisma.tbl_reminders.findMany({ where, select: LIST_SELECT, orderBy: [{ rem_create_at: "desc" }, { rem_id: "desc" }], take: 20 });
  return rows.map(reminderDto);
};

/** Fallidos de las últimas 48 horas que no se han reenviado (para el inicio). */
export const getRecentFailedReminders = async (ctx) => {
  const rows = await prisma.tbl_reminders.findMany({
    where: { cli_id: ctx.cliId, rem_state: FAILED, rem_update_at: { gte: new Date(Date.now() - 48 * HOUR_MS) }, resend_reminder: { is: null } },
    select: LIST_SELECT,
    orderBy: { rem_update_at: "desc" },
    take: 20,
  });
  return rows.map(reminderDto);
};

/** Reenvía un aviso FAILED: crea uno nuevo ligado (una sola vez por aviso) que sale en la próxima corrida. */
export const resendReminder = ({ remId, ctx }) =>
  withTransaction(
    async (tx) => {
      const before = await tx.tbl_reminders.findFirst({ where: { rem_id: remId, cli_id: ctx.cliId }, include: { resend_reminder: { select: { rem_id: true } } } });
      if (!before) throw notFound(NOT_FOUND);
      if (before.rem_state !== FAILED) throw httpError(409, "Solo se reenvía un recordatorio fallido.");
      if (before.resend_reminder) throw httpError(409, "Este recordatorio ya se reenvió.");
      const newRemId = newId();
      await tx.tbl_reminders.create({
        data: {
          rem_id: newRemId,
          cli_id: ctx.cliId,
          rem_type: before.rem_type,
          apt_id: before.apt_id,
          clr_id: before.clr_id,
          rem_source_id: before.rem_source_id,
          rem_target_at: before.rem_target_at,
          rem_resend_seq: before.rem_resend_seq + 1,
          rem_resent_from: before.rem_id,
          own_id: before.own_id,
          pet_id: before.pet_id,
          rem_scheduled_at: new Date(),
          rem_state: PENDING,
          rem_create_by: ctx.useId,
          rem_update_by: ctx.useId,
        },
      });
      await writeAudit(tx, { entity: AUDIT_ENTITIES.REMINDER, recordId: remId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes: [{ field: "reenviado", oldValue: null, newValue: newRemId }] });
      return { message: "Recordatorio reenviado: sale en la próxima revisión.", remId: newRemId };
    },
    { idempotent: true }
  );

/** "No enviar" un aviso PENDING. */
export const skipReminder = ({ remId, ctx }) =>
  withTransaction(
    async (tx) => {
      const before = await tx.tbl_reminders.findFirst({ where: { rem_id: remId, cli_id: ctx.cliId }, select: { rem_state: true } });
      if (!before) throw notFound(NOT_FOUND);
      const { count } = await tx.tbl_reminders.updateMany({
        where: { rem_id: remId, cli_id: ctx.cliId, rem_state: PENDING },
        data: { rem_state: CANCELLED, rem_reason: "No enviar: lo pidió la clínica.", rem_update_by: ctx.useId },
      });
      if (count === 0) throw httpError(409, "Solo se deja de enviar un recordatorio pendiente.");
      await writeAudit(tx, { entity: AUDIT_ENTITIES.REMINDER, recordId: remId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes: [{ field: "rem_state", oldValue: PENDING, newValue: CANCELLED }] });
      return { message: "El recordatorio no se enviará." };
    },
    { idempotent: true }
  );
