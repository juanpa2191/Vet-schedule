// Recordatorios (ADR-0018): activar exige una prueba; las credenciales se cifran y no vuelven; la corrida
// crea los avisos sin repetir y los envía después, dentro de la ventana, por el canal autorizado, con
// hasta 3 intentos; un aviso de una cita que cambió no sale.
import crypto from "node:crypto";
import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

process.env.MESSAGING_SECRETS_KEY = crypto.randomBytes(32).toString("base64");
const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/reminders/reminders.service.js");
const { decryptSecret, MESSAGING_KEY } = await import("../../../../src/common/utils/secrets.utils.js");

const CLINIC = testId(900);
const ADMIN = testId(1);
const REM = testId(60);
const APT = testId(61);
const OWNER = testId(62);
const ctx = { useId: ADMIN, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const T = (hhmm) => new Date(`1970-01-01T${hhmm}:00.000Z`);
const SETTINGS = { enabled: true, emailEnabled: true, whatsappEnabled: true, preferredChannel: "WHATSAPP", appointmentHours: 24, vaccineDays: 7, windowStart: "08:00", windowEnd: "20:00" };
const settingsRow = (extra = {}) => ({
  rst_id: testId(70),
  cli_id: CLINIC,
  rst_enabled: true,
  rst_email_enabled: true,
  rst_whatsapp_enabled: true,
  rst_preferred_channel: "WHATSAPP",
  rst_appointment_hours: 24,
  rst_vaccine_days: 7,
  rst_window_start: T("08:00"),
  rst_window_end: T("20:00"),
  rst_provider: "SIMULATED",
  rst_credentials_enc: null,
  rst_tested_at: new Date("2026-12-01T00:00:00Z"),
  ...extra,
});
// 15:00 UTC = 10:00 en Bogotá: dentro de la ventana.
const NOW = new Date("2027-01-11T15:00:00Z");
const START = new Date("2027-01-12T14:00:00Z");
const pending = (extra = {}) => ({
  rem_id: REM,
  rem_type: "APPOINTMENT",
  rem_target_at: START,
  rem_attempts: 0,
  apt_id: APT,
  clr_id: null,
  own_id: OWNER,
  tbl_owners: { own_name: "Ana", own_email: "ana@correo.test", own_mobile: "+573001112233", sta_id: 1 },
  tbl_pets: { pet_name: "Toby", sta_id: 1, pet_deceased_at: null },
  tbl_appointments: { apt_state: "SCHEDULED", apt_start: START, apt_type: "CONSULTATION", vet_user: { use_name: "Vera", use_lastname: "Vet" } },
  tbl_clinical_records: null,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_name: "Clínica Norte", cli_phone: "604 111 2233", cli_email: "norte@clinica.test", cli_timezone: "America/Bogota" });
  prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow());
  prismaMock.tbl_appointments.findMany.mockResolvedValue([]);
  prismaMock.tbl_clinical_records.findMany.mockResolvedValue([]);
  prismaMock.tbl_reminders.findMany.mockResolvedValue([]);
  prismaMock.tbl_reminders.createMany.mockResolvedValue({ count: 0 });
  prismaMock.tbl_reminders.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.tbl_data_consents.findFirst.mockResolvedValue({ dco_channel_email: true, dco_channel_whatsapp: true, dco_revoked_at: null });
});

describe("configuración", () => {
  it("las credenciales se cifran con MESSAGING_SECRETS_KEY, obligan a probar de nuevo y no vuelven a la pantalla", async () => {
    await expect(service.saveReminderSettings({ settings: { ...SETTINGS, enabled: false }, credentials: { apiKey: "abc" }, ctx })).resolves.toMatchObject({ testedAt: null });
    const data = prismaMock.tbl_reminder_settings.update.mock.calls[0][0].data;
    expect(data.rst_tested_at).toBeNull();
    expect(JSON.parse(decryptSecret(data.rst_credentials_enc, MESSAGING_KEY))).toEqual({ apiKey: "abc" });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data.some((row) => row.aud_field === "credenciales" && row.aud_new_value === "cambiadas")).toBe(true);
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow({ rst_credentials_enc: data.rst_credentials_enc }));
    const read = await service.getReminderSettings(ctx);
    expect(read).toMatchObject({ hasCredentials: true, clinicEmail: "norte@clinica.test" });
    expect(JSON.stringify(read)).not.toContain("abc");
  });

  it("activar sin una prueba exitosa responde 400; cambiar los canales borra la prueba", async () => {
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow({ rst_enabled: false, rst_tested_at: null }));
    await expect(service.saveReminderSettings({ settings: SETTINGS, ctx })).rejects.toMatchObject({ statusCode: 400, message: "Haz una prueba de envío exitosa antes de activar los recordatorios." });
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow());
    await expect(service.saveReminderSettings({ settings: { ...SETTINGS, emailEnabled: false }, ctx })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.saveReminderSettings({ settings: { ...SETTINGS, appointmentHours: 12 }, ctx })).resolves.toMatchObject({ message: "Configuración de recordatorios guardada." });
  });

  it("la prueba sale al teléfono de la clínica por WhatsApp y deja la marca; si el proveedor falla, no", async () => {
    await expect(service.sendTestReminder({ channel: "WHATSAPP" }, ctx)).resolves.toEqual({ ok: true, message: "Prueba enviada a 604 111 2233. Ya puedes activar los recordatorios." });
    expect(prismaMock.tbl_reminder_settings.update.mock.calls[0][0].data.rst_tested_at).toBeInstanceOf(Date);
    const { encryptSecret } = await import("../../../../src/common/utils/secrets.utils.js");
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow({ rst_credentials_enc: encryptSecret(JSON.stringify({ simulate: "error" }), MESSAGING_KEY) }));
    prismaMock.tbl_reminder_settings.update.mockClear();
    await expect(service.sendTestReminder({ channel: "EMAIL" }, ctx)).resolves.toMatchObject({ ok: false });
    expect(prismaMock.tbl_reminder_settings.update).not.toHaveBeenCalled();
  });
});

describe("corrida", () => {
  it("apagado no hace nada", async () => {
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow({ rst_enabled: false }));
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toEqual({ created: 0, sent: 0, failed: 0, skipped: 0 });
    expect(prismaMock.tbl_reminders.createMany).not.toHaveBeenCalled();
  });

  it("crea el aviso de una cita con skipDuplicates (DOM-28) y lo envía por WhatsApp con el texto guardado", async () => {
    prismaMock.tbl_appointments.findMany.mockResolvedValue([{ apt_id: APT, apt_start: START, pet_id: testId(63), tbl_pets: { own_id: OWNER } }]);
    prismaMock.tbl_reminders.createMany.mockResolvedValue({ count: 1 });
    prismaMock.tbl_reminders.findMany.mockResolvedValue([pending()]);
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toEqual({ created: 1, sent: 1, failed: 0, skipped: 0 });
    const created = prismaMock.tbl_reminders.createMany.mock.calls[0][0];
    expect(created.skipDuplicates).toBe(true);
    expect(created.data[0]).toMatchObject({ rem_type: "APPOINTMENT", apt_id: APT, rem_source_id: APT, rem_target_at: START, rem_state: "PENDING", own_id: OWNER });
    expect(created.data[0].rem_scheduled_at.toISOString()).toBe("2027-01-11T15:00:00.000Z");
    const sent = prismaMock.tbl_reminders.updateMany.mock.calls[0][0];
    expect(sent.where).toEqual({ rem_id: REM, cli_id: CLINIC, rem_state: "PENDING" });
    expect(sent.data).toMatchObject({ rem_state: "SENT", rem_channel: "WHATSAPP", rem_destination: "+573001112233", rem_provider_ref: `SIM-${REM}`, rem_attempts: 1 });
    expect(sent.data.rem_message).toContain("Clínica Norte te recuerda la cita de consulta de Toby el martes 12 de enero a las 9:00 a. m. con Vera Vet");
  });

  it("crea el aviso de una desparasitación cerrada que vence, salvo que una posterior cubra su tipo (ADR-0021)", async () => {
    const PET = testId(63);
    const pet = { own_id: OWNER, sta_id: 1, pet_deceased_at: null, tbl_owners: { sta_id: 1 } };
    const due = (clrId, type, attended) => ({ clr_id: clrId, pet_id: PET, clr_attended_at: new Date(attended), tbl_pets: pet, tbl_dewormings: { dwm_type: type, dwm_next_date: new Date("2027-01-15T00:00:00Z") } });
    const internal = due(testId(80), "INTERNAL", "2026-10-15T15:00:00Z");
    const both = due(testId(81), "BOTH", "2026-12-15T15:00:00Z");
    const coveredByBoth = due(testId(82), "EXTERNAL", "2026-12-01T15:00:00Z");
    prismaMock.tbl_clinical_records.findMany.mockImplementation(async ({ where }) => {
      if (where.clr_type !== "DEWORMING") return [];
      return [internal, coveredByBoth, both];
    });
    prismaMock.tbl_reminders.createMany.mockResolvedValue({ count: 0 });
    await service.runClinicReminders(ctx, NOW);
    const rows = prismaMock.tbl_reminders.createMany.mock.calls[0][0].data;
    // La interna y la externa ya las cubre la de ambos tipos, más reciente; solo esa avisa.
    expect(rows.map((row) => [row.rem_type, row.clr_id])).toEqual([["DEWORMING_DUE", testId(81)]]);
    expect(rows[0]).toMatchObject({ rem_source_id: testId(81), own_id: OWNER, pet_id: PET, rem_target_at: new Date("2027-01-15T00:00:00Z") });
    prismaMock.tbl_clinical_records.findMany.mockReset();
  });

  it("el aviso de desparasitación sale con su texto; si se anuló, no sale", async () => {
    const reminder = pending({ rem_type: "DEWORMING_DUE", apt_id: null, clr_id: testId(81), tbl_appointments: null, tbl_clinical_records: { clr_state: "CLOSED", tbl_vaccinations: null, tbl_dewormings: { dwm_next_date: new Date("2027-01-15T00:00:00Z") } } });
    prismaMock.tbl_reminders.findMany.mockResolvedValue([reminder]);
    await service.runClinicReminders(ctx, NOW);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls[0][0].data.rem_message).toContain("a Toby le toca la desparasitación el viernes 15 de enero");
    prismaMock.tbl_reminders.findMany.mockResolvedValue([{ ...reminder, tbl_clinical_records: { ...reminder.tbl_clinical_records, clr_state: "VOIDED" } }]);
    await service.runClinicReminders(ctx, NOW);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls.at(-1)[0].data).toMatchObject({ rem_state: "SKIPPED", rem_reason: "La desparasitación ya no está cerrada." });
  });

  it("fuera de la ventana de la clínica no envía", async () => {
    prismaMock.tbl_reminders.findMany.mockResolvedValue([pending()]);
    await service.runClinicReminders(ctx, new Date("2027-01-11T03:00:00Z"));
    expect(prismaMock.tbl_reminders.updateMany).not.toHaveBeenCalled();
  });

  it("sin consentimiento vigente queda SKIPPED con el motivo; una cita que cambió queda CANCELLED", async () => {
    prismaMock.tbl_data_consents.findFirst.mockResolvedValue({ dco_channel_email: true, dco_channel_whatsapp: true, dco_revoked_at: new Date() });
    prismaMock.tbl_reminders.findMany.mockResolvedValue([pending(), pending({ rem_id: testId(64), tbl_appointments: { ...pending().tbl_appointments, apt_state: "CANCELLED" } })]);
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toMatchObject({ sent: 0, skipped: 2 });
    expect(prismaMock.tbl_reminders.updateMany.mock.calls.map((call) => [call[0].data.rem_state, call[0].data.rem_reason])).toEqual([
      ["SKIPPED", "El propietario revocó la autorización de datos."],
      ["CANCELLED", "La cita cambió o se canceló."],
    ]);
  });

  it("si el proveedor no responde se reintenta; al tercer intento queda FAILED", async () => {
    const { encryptSecret } = await import("../../../../src/common/utils/secrets.utils.js");
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow({ rst_credentials_enc: encryptSecret(JSON.stringify({ simulate: "error" }), MESSAGING_KEY) }));
    prismaMock.tbl_reminders.findMany.mockResolvedValue([pending(), pending({ rem_id: testId(65), rem_attempts: 2 })]);
    await service.runClinicReminders(ctx, NOW);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls.map((call) => [call[0].data.rem_state, call[0].data.rem_attempts])).toEqual([
      ["PENDING", 1],
      ["FAILED", 3],
    ]);
  });
});

describe("por la cuenta de WhatsApp de la clínica (ADR-0023, ficha 13.14)", () => {
  const PET = testId(63);
  const CNV = testId(66);
  const account = (extra = {}) => ({ wac_id: testId(67), cli_id: CLINIC, wac_provider: "SIMULATED", wac_phone_number_id: `SIM-${CLINIC}`, wac_waba_id: null, wac_state: "ACTIVE", wac_credentials_enc: null, ...extra });
  const withAccount = (row) => prismaMock.tbl_whatsapp_accounts.findFirst.mockResolvedValue(row);
  const sentMessage = () => prismaMock.tbl_conversation_messages.create.mock.calls[0]?.[0].data;

  beforeEach(() => {
    prismaMock.tbl_reminders.findMany.mockResolvedValue([pending({ pet_id: PET })]);
    prismaMock.tbl_conversations.findFirst.mockResolvedValue(null);
    prismaMock.tbl_conversations.create.mockResolvedValue({ cnv_id: CNV });
    prismaMock.tbl_conversations.update.mockResolvedValue({ cnv_id: CNV });
    prismaMock.tbl_conversation_messages.create.mockResolvedValue({});
  });
  afterEach(() => prismaMock.tbl_whatsapp_accounts.findFirst.mockReset());

  it("sale por la cuenta ACTIVE y queda como TEMPLATE con rem_id en una conversación nueva ligada al propietario y la mascota", async () => {
    withAccount(account());
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toMatchObject({ sent: 1, failed: 0 });
    expect(prismaMock.tbl_whatsapp_accounts.findFirst.mock.calls[0][0]).toEqual({ where: { cli_id: CLINIC, wac_state: "ACTIVE" } });
    const message = sentMessage();
    expect(message).toEqual(
      expect.objectContaining({ cli_id: CLINIC, cnv_id: CNV, cms_direction: "OUT", cms_type: "TEMPLATE", rem_id: REM, cms_provider_id: `SIM-${message.cms_id}`, cms_state: "DELIVERED", cms_error: null })
    );
    expect(message.cms_text).toContain("Clínica Norte te recuerda la cita de consulta de Toby");
    expect(message.use_id_author).toBeUndefined();
    const conversation = prismaMock.tbl_conversations.create.mock.calls[0][0].data;
    expect(conversation).toEqual(
      expect.objectContaining({ cli_id: CLINIC, cnv_contact: "+573001112233", own_id: OWNER, pet_id: PET, cnv_state: "OPEN", cnv_last_inbound_at: null, cnv_unread: 0 })
    );
    expect(conversation.cnv_last_preview).toContain("Clínica Norte te recuerda");
    const sent = prismaMock.tbl_reminders.updateMany.mock.calls[0][0];
    expect(sent.where).toEqual({ rem_id: REM, cli_id: CLINIC, rem_state: "PENDING" });
    expect(sent.data).toMatchObject({ rem_state: "SENT", rem_channel: "WHATSAPP", rem_provider_ref: `SIM-${message.cms_id}`, rem_attempts: 1 });
  });

  it("en una conversación que ya existe conserva el ligado y no toca los no leídos ni la ventana", async () => {
    withAccount(account());
    const lastInbound = new Date(Date.now() - 60 * 60 * 1000);
    prismaMock.tbl_conversations.findFirst.mockResolvedValue({ cnv_id: CNV, own_id: testId(90), pet_id: null, cnv_last_message_at: lastInbound, cnv_last_inbound_at: lastInbound, cnv_unread: 3 });
    await service.runClinicReminders(ctx, NOW);
    expect(prismaMock.tbl_conversations.create).not.toHaveBeenCalled();
    const { where, data } = prismaMock.tbl_conversations.update.mock.calls[0][0];
    expect(where).toEqual({ cnv_id: CNV, cli_id: CLINIC });
    expect(Object.keys(data).sort()).toEqual(["cnv_last_message_at", "cnv_last_preview"]);
    expect(sentMessage()).toMatchObject({ cnv_id: CNV, rem_id: REM });
  });

  it("rechazado: el aviso y el mensaje quedan FAILED con el error", async () => {
    withAccount(account({ wac_credentials_enc: (await import("../../../../src/common/utils/secrets.utils.js")).encryptSecret(JSON.stringify({ simulate: "reject" }), MESSAGING_KEY) }));
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toMatchObject({ sent: 0, failed: 1 });
    expect(sentMessage()).toMatchObject({ cms_type: "TEMPLATE", cms_state: "FAILED", cms_provider_id: null, rem_id: REM });
    expect(sentMessage().cms_error).toContain("Rechazo simulado");
    expect(prismaMock.tbl_reminders.updateMany.mock.calls[0][0].data).toMatchObject({ rem_state: "FAILED", rem_attempts: 1 });
  });

  it("servicio caído: se reintenta sin dejar mensaje; al tercer intento queda FAILED con su mensaje fallido", async () => {
    withAccount(account({ wac_credentials_enc: (await import("../../../../src/common/utils/secrets.utils.js")).encryptSecret(JSON.stringify({ simulate: "error" }), MESSAGING_KEY) }));
    prismaMock.tbl_reminders.findMany.mockResolvedValue([pending({ pet_id: PET }), pending({ rem_id: testId(65), pet_id: PET, rem_attempts: 2 })]);
    await service.runClinicReminders(ctx, NOW);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls.map((call) => [call[0].data.rem_state, call[0].data.rem_attempts])).toEqual([
      ["PENDING", 1],
      ["FAILED", 3],
    ]);
    expect(prismaMock.tbl_conversation_messages.create).toHaveBeenCalledTimes(1);
    expect(sentMessage()).toMatchObject({ rem_id: testId(65), cms_state: "FAILED" });
  });

  it("una carrera al crear la conversación del mismo celular (UNIQUE) se resuelve en la segunda vuelta", async () => {
    withAccount(account());
    const duplicate = Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
    prismaMock.tbl_conversations.create.mockRejectedValueOnce(duplicate);
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toMatchObject({ sent: 1 });
    expect(prismaMock.tbl_conversations.create).toHaveBeenCalledTimes(2);
    expect(prismaMock.tbl_conversation_messages.create).toHaveBeenCalledTimes(1);
  });

  it("sin cuenta activa (nunca conectada o desconectada) sale por el proveedor de los recordatorios, sin mensaje en la bandeja", async () => {
    withAccount(null);
    await expect(service.runClinicReminders(ctx, NOW)).resolves.toMatchObject({ sent: 1 });
    expect(prismaMock.tbl_reminders.updateMany.mock.calls[0][0].data).toMatchObject({ rem_state: "SENT", rem_provider_ref: `SIM-${REM}` });
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
  });

  it("un aviso por correo no usa la cuenta de WhatsApp", async () => {
    withAccount(account());
    prismaMock.tbl_reminder_settings.findFirst.mockResolvedValue(settingsRow({ rst_preferred_channel: "EMAIL" }));
    await service.runClinicReminders(ctx, NOW);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls[0][0].data).toMatchObject({ rem_state: "SENT", rem_channel: "EMAIL", rem_provider_ref: `SIM-${REM}` });
    expect(prismaMock.tbl_conversation_messages.create).not.toHaveBeenCalled();
  });
});

describe("desde la agenda y la pantalla", () => {
  it("cancelar los avisos de una cita toca solo los pendientes de esa cita y clínica", async () => {
    await service.cancelAppointmentReminders(prismaMock, APT, "La cita se canceló.", ctx);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls[0][0]).toEqual({
      where: { cli_id: CLINIC, apt_id: APT, rem_state: "PENDING" },
      data: { rem_state: "CANCELLED", rem_reason: "La cita se canceló.", rem_update_by: ADMIN },
    });
  });

  it("reenviar solo un FAILED que no se haya reenviado; no enviar solo un PENDING", async () => {
    prismaMock.tbl_reminders.findFirst.mockResolvedValue({ rem_id: REM, rem_state: "SENT", resend_reminder: null });
    await expect(service.resendReminder({ remId: REM, ctx })).rejects.toMatchObject({ statusCode: 409, message: "Solo se reenvía un recordatorio fallido." });
    prismaMock.tbl_reminders.findFirst.mockResolvedValue({ rem_id: REM, rem_state: "FAILED", rem_resend_seq: 0, rem_type: "APPOINTMENT", apt_id: APT, clr_id: null, rem_source_id: APT, rem_target_at: START, own_id: OWNER, pet_id: testId(63), resend_reminder: null });
    await expect(service.resendReminder({ remId: REM, ctx })).resolves.toMatchObject({ message: "Recordatorio reenviado: sale en la próxima revisión." });
    expect(prismaMock.tbl_reminders.create.mock.calls[0][0].data).toMatchObject({ rem_resent_from: REM, rem_resend_seq: 1, rem_state: "PENDING" });
    prismaMock.tbl_reminders.findFirst.mockResolvedValue({ rem_state: "SENT" });
    prismaMock.tbl_reminders.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.skipReminder({ remId: REM, ctx })).rejects.toMatchObject({ statusCode: 409 });
  });
});
