import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/appointments/appointments.service.js");
const terms = await import("../../../../src/modules/clinical/appointments/appointmentsTerms.js");
const { saveAppointmentSchema, cancelAppointmentSchema } = await import("../../../../src/modules/clinical/appointments/appointments.validation.js");

const CLINIC = testId(900);
const VET = testId(2);
const OTHER_VET = testId(4);
const PET = testId(50);
const APT = testId(60);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const HOUR = 60 * 60 * 1000;
// Mañana a las 15:00 UTC (10:00 en Bogotá): futuro y lejos de la medianoche de la clínica.
const tomorrowAt = (hourUtc, minutes = 0) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(hourUtc, minutes, 0, 0);
  return date;
};
const START = tomorrowAt(15);
const appointment = (extra = {}) => ({
  apt_id: APT,
  cli_id: CLINIC,
  pet_id: PET,
  use_id_vet: VET,
  apt_type: "CONSULTATION",
  apt_state: "SCHEDULED",
  apt_start: START,
  apt_end: new Date(START.getTime() + HOUR / 2),
  apt_reason: "Vómito",
  apt_comments: null,
  ...extra,
});

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, pet_deceased_at: null, pet_birth_date: null, spe_id: null });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-1" });
  prismaMock.tbl_appointments.findUnique.mockResolvedValue(null);
  prismaMock.tbl_appointments.findFirst.mockResolvedValue(null);
  // Horario de la clínica abierto todo el día, también en festivos (ADR-0019): las pruebas de la agenda no dependen de él.
  prismaMock.tbl_clinic_hours.findMany.mockResolvedValue(
    [1, 2, 3, 4, 5, 6, 7, 8].map((weekday) => ({ chr_weekday: weekday, chr_open: new Date("1970-01-01T00:00:00Z"), chr_close: new Date("1970-01-01T23:55:00Z") }))
  );
  prismaMock.tbl_vet_hours.findMany.mockResolvedValue([]);
  prismaMock.tbl_clinic_closures.findMany.mockResolvedValue([]);
  prismaMock.tbl_vet_absences.findMany.mockResolvedValue([]);
});

describe("reglas de la agenda (ADR-0013)", () => {
  it("máquina de estados: terminales sin salida, reprogramar vuelve a SCHEDULED, editar conserva el estado", () => {
    expect(terms.assertTransition("reschedule", "CONFIRMED").to).toBe("SCHEDULED");
    expect(terms.assertTransition("edit", "CONFIRMED").to).toBe("CONFIRMED");
    expect(() => terms.assertTransition("confirm", "CONFIRMED")).toThrow("No se puede confirmar una cita confirmada.");
    for (const state of ["ATTENDED", "NO_SHOW", "CANCELLED"]) expect(() => terms.assertTransition("cancel", state)).toThrow();
  });

  it("la inasistencia solo se ofrece después de la hora de inicio", () => {
    const future = appointment();
    expect(terms.allowedActions(future)).toEqual(["edit", "confirm", "attend", "cancel"]);
    expect(terms.allowedActions(future, new Date(START.getTime() + 1))).toContain("noShow");
    expect(terms.allowedActions(appointment({ apt_state: "ATTENDED" }))).toEqual([]);
  });

  it("duración de 5 minutos a 8 horas, en el mismo día de la clínica; los rangos que se tocan no se cruzan", () => {
    const at = (iso) => new Date(iso);
    expect(terms.rangeProblem(at("2027-01-10T15:00:00Z"), at("2027-01-10T15:30:00Z"), "America/Bogota")).toBeNull();
    expect(terms.rangeProblem(at("2027-01-10T15:00:00Z"), at("2027-01-10T15:03:00Z"), "America/Bogota")).toBe("La cita dura de 5 minutos a 8 horas.");
    expect(terms.rangeProblem(at("2027-01-10T15:00:00Z"), at("2027-01-10T14:00:00Z"), "America/Bogota")).toBe("La hora de fin debe ser posterior a la de inicio.");
    // 23:30 a 00:30 en Bogotá (04:30 a 05:30 UTC): cruza la medianoche de la clínica.
    expect(terms.rangeProblem(at("2027-01-11T04:30:00Z"), at("2027-01-11T05:30:00Z"), "America/Bogota")).toBe("La cita empieza y termina el mismo día.");
    // Termina justo a medianoche: sigue siendo el mismo día.
    expect(terms.rangeProblem(at("2027-01-11T04:30:00Z"), at("2027-01-11T05:00:00Z"), "America/Bogota")).toBeNull();
    expect(terms.overlaps({ start: "2027-01-10T15:00:00Z", end: "2027-01-10T15:30:00Z" }, { start: "2027-01-10T15:30:00Z", end: "2027-01-10T16:00:00Z" })).toBe(false);
    expect(terms.overlaps({ start: "2027-01-10T15:00:00Z", end: "2027-01-10T15:31:00Z" }, { start: "2027-01-10T15:30:00Z", end: "2027-01-10T16:00:00Z" })).toBe(true);
  });

  it("validación: tipo conocido, inicio ISO y motivo de cancelación de 5 a 300", async () => {
    expect(await runSchema(saveAppointmentSchema, { petId: PET, vetId: VET, type: "SURGERY", start: "mañana" })).toEqual(
      expect.arrayContaining(["El tipo de cita no es válido.", "La hora de inicio no es válida."])
    );
    expect(await runSchema(cancelAppointmentSchema, { aptId: APT, reason: "no" })).toContain("El motivo de la cancelación debe tener entre 5 y 300 caracteres.");
  });
});

describe("appointments.service (ADR-0013)", () => {
  it("agenda bloqueando mascota y veterinario, con fin por defecto a los 30 minutos", async () => {
    const result = await service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), reason: " Vómito ", ctx, idempotencyKey: KEY });
    const locks = prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0]);
    expect(locks[0]).toMatch(/FROM tbl_pets/);
    expect(locks[1]).toMatch(/FROM tbl_users/);
    const row = prismaMock.tbl_appointments.create.mock.calls[0][0].data;
    expect(row).toMatchObject({ cli_id: CLINIC, pet_id: PET, use_id_vet: VET, apt_state: "SCHEDULED", apt_reason: "Vómito", apt_idempotency_key: KEY });
    expect(row.apt_end.getTime() - row.apt_start.getTime()).toBe(HOUR / 2);
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "CREATE", aph_state_to: "SCHEDULED", aph_operation_id: "op-1" });
    expect(result).toEqual({ message: "Cita agendada.", aptId: row.apt_id });
  });

  it("un cruce con otra cita activa del veterinario responde 409 con la cita que choca", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ apt_start: START, apt_end: new Date(START.getTime() + HOUR / 2), tbl_pets: { pet_name: "Luna" } });
    await expect(service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), ctx })).rejects.toMatchObject({
      statusCode: 409,
      message: "El veterinario ya tiene una cita de 10:00 a 10:30 con Luna.",
    });
    const where = prismaMock.tbl_appointments.findFirst.mock.calls[0][0].where;
    // DOM-06: una cita en sala cuenta; una llegada sin cita no bloquea (ADR-0022).
    expect(where).toMatchObject({ cli_id: CLINIC, use_id_vet: VET, apt_state: { in: ["SCHEDULED", "CONFIRMED", "ARRIVED"] }, apt_walk_in: false });
    expect(prismaMock.tbl_appointments.create).not.toHaveBeenCalled();
  });

  it("rechaza mascota fallecida, veterinario sin tarjeta y citas en el pasado", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, sta_id: 1, pet_deceased_at: new Date("2026-01-01") });
    await expect(service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), ctx })).rejects.toMatchObject({ message: "La mascota falleció: no admite citas." });
    prismaMock.tbl_users.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, sta_id: 1, use_professional_card: null });
    await expect(service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), ctx })).rejects.toMatchObject({ statusCode: 400 });
    // Ayer a las 10:00 en Bogotá, no "hace 2 horas": entre la 1:30 y las 2:00 a. m. esa cita cruzaba la medianoche.
    await expect(service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: new Date(START.getTime() - 48 * HOUR).toISOString(), ctx })).rejects.toMatchObject({
      message: "La cita no puede empezar en el pasado.",
    });
  });

  it("reprogramar una confirmada la devuelve a SCHEDULED; cambiar solo el motivo conserva el estado", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: VET }); // lectura para saber qué bloquear
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "CONFIRMED" }));
    const later = new Date(START.getTime() + HOUR);
    await expect(service.saveAppointment({ aptId: APT, vetId: OTHER_VET, type: "CONSULTATION", start: later.toISOString(), reason: "Vómito", ctx })).resolves.toEqual({ message: "Cita reprogramada." });
    expect(prismaMock.tbl_appointments.update.mock.calls[0][0].data).toMatchObject({ apt_state: "SCHEDULED", use_id_vet: OTHER_VET, apt_start: later });
    expect(prismaMock.tbl_appointments.findFirst.mock.calls.at(-1)[0].where.apt_id).toEqual({ not: APT });

    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: VET });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "CONFIRMED" }));
    await expect(service.saveAppointment({ aptId: APT, vetId: VET, type: "CONSULTATION", start: START.toISOString(), reason: "Diarrea", ctx })).resolves.toEqual({ message: "Cita guardada." });
    expect(prismaMock.tbl_appointments.update.mock.calls[1][0].data).toMatchObject({ apt_state: "CONFIRMED", apt_reason: "Diarrea" });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[1][0].data).toMatchObject({ aph_action: "EDIT", aph_state_from: "CONFIRMED", aph_state_to: "CONFIRMED" });
  });

  it("confirmar, cancelar con motivo y la inasistencia solo después de empezar", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValue(appointment());
    await expect(service.confirmAppointment({ aptId: APT, ctx })).resolves.toEqual({ message: "Cita confirmada." });
    await expect(service.markNoShowAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.cancelAppointment({ aptId: APT, reason: "  El propietario no puede  ", ctx })).resolves.toEqual({ message: "Cita cancelada." });
    expect(prismaMock.tbl_appointments.update.mock.calls.at(-1)[0].data).toMatchObject({ apt_state: "CANCELLED", apt_cancel_reason: "El propietario no puede" });
    // ADR-0018: el aviso pendiente de la cita cancelada no sale.
    expect(prismaMock.tbl_reminders.updateMany.mock.calls.at(-1)[0]).toMatchObject({ where: { apt_id: APT, rem_state: "PENDING" }, data: { rem_state: "CANCELLED", rem_reason: "La cita se canceló." } });
    prismaMock.tbl_appointments.findUnique.mockResolvedValue(appointment({ apt_start: new Date(Date.now() - HOUR) }));
    await expect(service.markNoShowAppointment({ aptId: APT, ctx })).resolves.toEqual({ message: "Inasistencia registrada." });
  });

  it("atender crea una consulta abierta con el veterinario de la cita y la liga, en la misma transacción", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: OTHER_VET });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ use_id_vet: OTHER_VET }));
    const result = await service.attendAppointment({ aptId: APT, ctx });
    const locks = prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0]);
    expect(locks[0]).toMatch(/FROM tbl_pets/);
    expect(locks[1]).toMatch(/FROM tbl_appointments/);
    const base = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    expect(base).toMatchObject({ clr_type: "CONSULTATION", use_id_vet: OTHER_VET, pet_id: PET });
    expect(prismaMock.tbl_consultation_exams.createMany.mock.calls[0][0].data).toHaveLength(12);
    expect(prismaMock.tbl_appointments.update.mock.calls[0][0].data).toMatchObject({ apt_state: "ATTENDED", clr_id_attention: base.clr_id });
    expect(result).toEqual({ message: "Cita atendida.", clrId: base.clr_id, recordType: "CONSULTATION" });
  });

  it("atender con vacunación crea la vacunación con sus reglas", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: VET });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_type: "VACCINATION" }));
    const result = await service.attendAppointment({ aptId: APT, vaccination: { vaccineOther: "Rabia", lot: "L-1" }, ctx });
    expect(prismaMock.tbl_vaccinations.create.mock.calls[0][0].data).toMatchObject({ vac_vaccine_other: "Rabia", vac_lot: "L-1" });
    expect(result.recordType).toBe("VACCINATION");
  });

  it("atender con desparasitación la crea ligada a la cita (ADR-0021, decisión 8)", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: VET });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_type: "DEWORMING" }));
    const result = await service.attendAppointment({ aptId: APT, deworming: { type: "EXTERNAL", productOther: "Bravecto", route: "ORAL" }, ctx });
    expect(prismaMock.tbl_clinical_records.create.mock.calls[0][0].data).toMatchObject({ clr_type: "DEWORMING", use_id_vet: VET });
    expect(prismaMock.tbl_dewormings.create.mock.calls[0][0].data).toMatchObject({ clr_type: "DEWORMING", dwm_type: "EXTERNAL", dwm_product_other: "Bravecto" });
    expect(prismaMock.tbl_appointments.update.mock.calls[0][0].data).toMatchObject({ apt_state: "ATTENDED", clr_id_attention: result.clrId });
    expect(result.recordType).toBe("DEWORMING");
  });

  it("una cita cancelada no se atiende", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: VET });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "CANCELLED" }));
    await expect(service.attendAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.tbl_clinical_records.create).not.toHaveBeenCalled();
  });

  it("cerrar con control: la cita es el día de próximo control, tipo CONTROL y ligada a la consulta", async () => {
    const day = START.toISOString().slice(0, 10);
    const record = { clr_id: testId(70), cli_id: CLINIC, pet_id: PET, clr_type: "CONSULTATION", clr_state: "OPEN", use_id_vet: VET, clr_attended_at: new Date() };
    const consultation = { con_reason: "Otitis", con_weight_kg: "10.000", con_presumptive_diagnosis: "Otitis", con_next_control_date: new Date(`${day}T00:00:00Z`) };
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValue({ pet_id: PET, use_id_vet: VET });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record);
    prismaMock.tbl_consultations.findUnique.mockResolvedValue(consultation);
    prismaMock.tbl_consultation_exams.findMany.mockResolvedValue([]);

    const otherDay = new Date(START.getTime() + 24 * HOUR).toISOString();
    await expect(service.closeConsultationWithControl({ clrId: testId(70), control: { start: otherDay }, ctx })).rejects.toMatchObject({
      message: "La cita del control debe ser el día de próximo control de la consulta.",
    });

    const result = await service.closeConsultationWithControl({ clrId: testId(70), control: { start: START.toISOString() }, ctx });
    const locks = prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0]);
    expect(locks.slice(-3)).toEqual([expect.stringMatching(/FROM tbl_pets/), expect.stringMatching(/FROM tbl_clinical_records/), expect.stringMatching(/FROM tbl_users/)]);
    const row = prismaMock.tbl_appointments.create.mock.calls[0][0].data;
    expect(row).toMatchObject({ apt_type: "CONTROL", clr_id_origin: testId(70), use_id_vet: VET });
    expect(prismaMock.tbl_clinical_records.update.mock.calls.at(-1)[0].data).toMatchObject({ clr_state: "CLOSED" });
    expect(result).toEqual({ message: "Consulta cerrada y control agendado.", aptId: row.apt_id });
  });

  it("el calendario pide las citas que se cruzan con el rango, con tope de 62 días", async () => {
    prismaMock.tbl_appointments.findMany.mockResolvedValue([]);
    await service.getAppointments({ from: "2027-01-01T05:00:00Z", to: "2027-01-08T05:00:00Z", vetId: VET }, ctx);
    expect(prismaMock.tbl_appointments.findMany.mock.calls[0][0].where).toMatchObject({
      cli_id: CLINIC,
      use_id_vet: VET,
      apt_start: { lt: new Date("2027-01-08T05:00:00Z") },
      apt_end: { gt: new Date("2027-01-01T05:00:00Z") },
    });
    await expect(service.getAppointments({ from: "2027-01-01T00:00:00Z", to: "2027-04-01T00:00:00Z" }, ctx)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("horario de atención en la agenda (ADR-0019, DOM-29)", () => {
  it("rechaza una cita fuera del horario de la clínica con el motivo, sin guardar nada", async () => {
    prismaMock.tbl_clinic_hours.findMany.mockResolvedValue([]);
    prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-1", use_name: "Vera", use_lastname: "Vet" });
    await expect(
      service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), ctx, idempotencyKey: KEY })
    ).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/^(La clínica no atiende los|El .* es festivo)/) });
    expect(prismaMock.tbl_appointments.create).not.toHaveBeenCalled();
  });

  it("fuera de horario (urgencia) se agenda con la marca, la nota en el historial y la bitácora", async () => {
    prismaMock.tbl_clinic_hours.findMany.mockResolvedValue([]);
    await service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), outsideHours: true, ctx, idempotencyKey: KEY });
    expect(prismaMock.tbl_appointments.create.mock.calls[0][0].data).toMatchObject({ apt_outside_hours: true });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "CREATE", aph_reason: service.OUTSIDE_HOURS_NOTE });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data.map((row) => row.aud_field)).toContain("apt_outside_hours");
  });

  it("una ausencia del veterinario bloquea su agenda ese día", async () => {
    prismaMock.tbl_vet_absences.findMany.mockResolvedValue([{ vab_start: new Date(START.getTime() - 24 * HOUR), vab_end: new Date(START.getTime() + 24 * HOUR) }]);
    prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-1", use_name: "Vera", use_lastname: "Vet" });
    await expect(
      service.saveAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), ctx, idempotencyKey: KEY })
    ).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/^Vera Vet está ausente hasta el /) });
  });

  it("la validación acepta la marca solo como booleano", async () => {
    expect(await runSchema(saveAppointmentSchema, { petId: PET, vetId: VET, type: "CONSULTATION", start: START.toISOString(), outsideHours: "sí" })).toContain(
      "La marca de fuera de horario no es válida."
    );
  });
});
