// Sala de espera (ADR-0022): transiciones nuevas, llegó, deshacer, urgente, llegó sin cita y la sala del día.
import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/appointments/appointments.service.js");
const terms = await import("../../../../src/modules/clinical/appointments/appointmentsTerms.js");
const { walkInAppointmentSchema, setUrgentAppointmentSchema } = await import("../../../../src/modules/clinical/appointments/appointments.validation.js");

const CLINIC = testId(900);
const VET = testId(2);
const PET = testId(50);
const APT = testId(60);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const TZ = "America/Bogota";
// Mañana a las 15:00 UTC: nunca es "hoy" en la clínica.
const TOMORROW = (() => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(15, 0, 0, 0);
  return date;
})();
const appointment = (extra = {}) => ({
  apt_id: APT,
  cli_id: CLINIC,
  pet_id: PET,
  use_id_vet: VET,
  apt_type: "CONSULTATION",
  apt_state: "SCHEDULED",
  apt_start: new Date(),
  apt_end: new Date(Date.now() + 30 * MINUTE),
  apt_arrived_at: null,
  apt_walk_in: false,
  apt_urgent: false,
  ...extra,
});

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: TZ });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, pet_deceased_at: null });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-1" });
  prismaMock.tbl_appointments.findUnique.mockResolvedValue(appointment());
  prismaMock.tbl_appointment_history.findMany.mockResolvedValue([]);
  prismaMock.tbl_sale_lines.findMany.mockResolvedValue([]);
});

describe("máquina de estados de la sala (ADR-0022, decisión 1)", () => {
  it("llegó desde agendada o confirmada; una segunda llegada responde el mensaje de la sala", () => {
    expect(terms.assertTransition("checkIn", "SCHEDULED").to).toBe("ARRIVED");
    expect(terms.assertTransition("checkIn", "CONFIRMED").to).toBe("ARRIVED");
    expect(() => terms.assertTransition("checkIn", "ARRIVED")).toThrow("La cita ya está en sala.");
    expect(() => terms.assertTransition("checkIn", "ATTENDED")).toThrow("No se puede marcar la llegada de una cita atendida.");
  });

  it("en sala: se atiende, se cancela y se edita; no es inasistencia ni se reprograma sin deshacer", () => {
    expect(terms.assertTransition("attend", "ARRIVED").to).toBe("ATTENDED");
    expect(terms.assertTransition("cancel", "ARRIVED").to).toBe("CANCELLED");
    expect(terms.assertTransition("edit", "ARRIVED").to).toBe("ARRIVED");
    expect(() => terms.assertTransition("noShow", "ARRIVED")).toThrow("No se puede marcar como inasistencia una cita en sala.");
    expect(() => terms.assertTransition("reschedule", "ARRIVED")).toThrow("No se puede reprogramar una cita en sala.");
    expect(terms.ACTIVE_STATES).toEqual(["SCHEDULED", "CONFIRMED", "ARRIVED"]);
  });

  it("acciones permitidas: llegó solo hoy; una llegada sin cita no se deshace", () => {
    const now = new Date();
    expect(terms.allowedActions(appointment(), now, TZ)).toEqual(["edit", "confirm", "checkIn", "attend", "noShow", "cancel"]);
    expect(terms.allowedActions(appointment({ apt_start: TOMORROW, apt_end: new Date(TOMORROW.getTime() + HOUR) }), now, TZ)).not.toContain("checkIn");
    expect(terms.allowedActions(appointment({ apt_state: "ARRIVED", apt_arrived_at: now }), now, TZ)).toEqual(["edit", "undoCheckIn", "urgent", "attend", "cancel"]);
    expect(terms.allowedActions(appointment({ apt_state: "ARRIVED", apt_arrived_at: now, apt_walk_in: true }), now, TZ)).toEqual(["edit", "urgent", "attend", "cancel"]);
  });

  it("deshacer vuelve al estado de antes del último CHECK_IN; sin esa línea, agendada", () => {
    const history = [
      { aph_action: "CREATE", aph_state_from: null },
      { aph_action: "CHECK_IN", aph_state_from: "SCHEDULED" },
      { aph_action: "UNDO_CHECK_IN", aph_state_from: "ARRIVED" },
      { aph_action: "CONFIRM", aph_state_from: "SCHEDULED" },
      { aph_action: "CHECK_IN", aph_state_from: "CONFIRMED" },
    ];
    expect(terms.stateBeforeCheckIn(history)).toBe("CONFIRMED");
    expect(terms.stateBeforeCheckIn([])).toBe("SCHEDULED");
  });

  it("columnas: en atención se deduce del registro abierto; inasistencia y cancelada no van a la sala", () => {
    expect(terms.waitingRoomColumn("CONFIRMED")).toBe("upcoming");
    expect(terms.waitingRoomColumn("ARRIVED")).toBe("waiting");
    expect(terms.waitingRoomColumn("ATTENDED", "OPEN")).toBe("inAttention");
    expect(terms.waitingRoomColumn("ATTENDED", "CLOSED")).toBe("attended");
    expect(terms.waitingRoomColumn("NO_SHOW")).toBeNull();
    expect(terms.waitingRoomColumn("CANCELLED")).toBeNull();
  });

  it("orden de la sala: urgentes primero y luego por llegada", () => {
    const rows = [
      { id: "b", urgent: false, arrivedAt: "2027-01-10T15:00:00Z" },
      { id: "c", urgent: true, arrivedAt: "2027-01-10T15:20:00Z" },
      { id: "a", urgent: false, arrivedAt: "2027-01-10T14:50:00Z" },
    ];
    expect(rows.sort(terms.compareWaiting).map((row) => row.id)).toEqual(["c", "a", "b"]);
    expect(terms.waitingMinutes(new Date(Date.now() - 12.5 * MINUTE))).toBe(12);
  });

  it("validación de la llegada sin cita: motivo de 3 a 300, tipo conocido y la clave de idempotencia", async () => {
    expect(await runSchema(walkInAppointmentSchema, { petId: PET, vetId: VET, type: "CONSULTATION", reason: "ab" })).toEqual([
      "El motivo debe tener entre 3 y 300 caracteres.",
    ]);
    expect(await runSchema(walkInAppointmentSchema, { petId: PET, vetId: VET, type: "SURGERY", reason: "Vómito" }, {})).toEqual(
      expect.arrayContaining(["El tipo de cita no es válido.", "Falta el encabezado Idempotency-Key (UUID) para crear."])
    );
    expect(await runSchema(setUrgentAppointmentSchema, { aptId: APT, urgent: "sí" })).toEqual(["La marca de urgente no es válida."]);
  });
});

describe("llegó, deshacer y urgente (ADR-0022)", () => {
  it("llegó: bloquea la cita, guarda la hora, cancela el aviso pendiente y escribe CHECK_IN", async () => {
    const before = Date.now();
    await expect(service.checkInAppointment({ aptId: APT, urgent: true, ctx, idempotencyKey: KEY })).resolves.toEqual({ message: "Llegada registrada." });
    expect(prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0])).toEqual([expect.stringMatching(/FROM tbl_appointments/)]);
    const data = prismaMock.tbl_appointments.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ apt_state: "ARRIVED", apt_urgent: true, apt_update_by: VET });
    expect(data.apt_arrived_at.getTime()).toBeGreaterThanOrEqual(before);
    expect(prismaMock.tbl_reminders.updateMany.mock.calls[0][0]).toMatchObject({
      where: { apt_id: APT, rem_state: "PENDING" },
      data: { rem_state: "CANCELLED", rem_reason: "La mascota ya llegó a la clínica." },
    });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({
      aph_action: "CHECK_IN",
      aph_state_from: "SCHEDULED",
      aph_state_to: "ARRIVED",
      aph_reason: "Urgente",
      aph_idempotency_key: KEY,
    });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data.map((row) => row.aud_operation)).toContain("LLEGADA");
  });

  it("llegó: otro día responde 409; una cita ya en sala responde 'La cita ya está en sala.'", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_start: TOMORROW, apt_end: new Date(TOMORROW.getTime() + HOUR) }));
    await expect(service.checkInAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409, message: "La llegada se marca el día de la cita." });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "ARRIVED", apt_arrived_at: new Date() }));
    await expect(service.checkInAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409, message: "La cita ya está en sala." });
    expect(prismaMock.tbl_appointments.update).not.toHaveBeenCalled();
  });

  it("una cita de otra clínica responde 404", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ cli_id: testId(901) }));
    await expect(service.checkInAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("deshacer: vuelve a confirmada según el historial y borra la hora de llegada", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "ARRIVED", apt_arrived_at: new Date(), apt_urgent: true }));
    prismaMock.tbl_appointment_history.findMany.mockResolvedValueOnce([
      { aph_action: "CREATE", aph_state_from: null },
      { aph_action: "CONFIRM", aph_state_from: "SCHEDULED" },
      { aph_action: "CHECK_IN", aph_state_from: "CONFIRMED" },
    ]);
    await expect(service.undoCheckInAppointment({ aptId: APT, ctx })).resolves.toEqual({ message: "Llegada deshecha." });
    expect(prismaMock.tbl_appointments.update.mock.calls[0][0].data).toMatchObject({ apt_state: "CONFIRMED", apt_arrived_at: null, apt_urgent: false });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "UNDO_CHECK_IN", aph_state_from: "ARRIVED", aph_state_to: "CONFIRMED" });
  });

  it("deshacer: una llegada sin cita no se deshace; una cita agendada tampoco", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "ARRIVED", apt_arrived_at: new Date(), apt_walk_in: true }));
    await expect(service.undoCheckInAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409, message: "Una llegada sin cita no se deshace: cancélala con su motivo." });
    await expect(service.undoCheckInAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.tbl_appointments.update).not.toHaveBeenCalled();
  });

  it("urgente: marca y escribe URGENT; repetir la misma marca no cambia nada", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValue(appointment({ apt_state: "ARRIVED", apt_arrived_at: new Date() }));
    await expect(service.setUrgentAppointment({ aptId: APT, urgent: true, ctx })).resolves.toEqual({ message: "Marcada como urgente." });
    expect(prismaMock.tbl_appointments.update.mock.calls[0][0].data).toEqual({ apt_urgent: true, apt_update_by: VET });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "URGENT", aph_state_from: "ARRIVED", aph_state_to: "ARRIVED" });
    await expect(service.setUrgentAppointment({ aptId: APT, urgent: false, ctx })).resolves.toEqual({ message: "No había cambios." });
    expect(prismaMock.tbl_appointments.update).toHaveBeenCalledTimes(1);
  });

  it("inasistencia desde la sala se rechaza; cancelar ('se fue') sí", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValue(appointment({ apt_state: "ARRIVED", apt_arrived_at: new Date(), apt_start: new Date(Date.now() - HOUR) }));
    await expect(service.markNoShowAppointment({ aptId: APT, ctx })).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.cancelAppointment({ aptId: APT, reason: "Se fue sin ser atendido", ctx })).resolves.toEqual({ message: "Cita cancelada." });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "CANCEL", aph_state_from: "ARRIVED", aph_reason: "Se fue sin ser atendido" });
  });

  it("atender desde la sala crea la consulta ligada", async () => {
    prismaMock.tbl_appointments.findFirst.mockResolvedValueOnce({ pet_id: PET, use_id_vet: VET });
    prismaMock.tbl_appointments.findUnique.mockResolvedValueOnce(appointment({ apt_state: "ARRIVED", apt_arrived_at: new Date() }));
    const result = await service.attendAppointment({ aptId: APT, ctx });
    expect(prismaMock.tbl_appointments.update.mock.calls[0][0].data).toMatchObject({ apt_state: "ATTENDED", clr_id_attention: result.clrId });
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "ATTEND", aph_state_from: "ARRIVED" });
  });
});

describe("llegó sin cita (ADR-0022, decisión 3)", () => {
  it("crea la cita en sala, marcada, de 30 minutos, sin validar horario ni cruces; bloquea solo la mascota", async () => {
    prismaMock.tbl_appointments.findUnique.mockResolvedValue(null); // la clave de idempotencia es nueva
    const result = await service.walkInAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", reason: " Cojea ", urgent: true, ctx, idempotencyKey: KEY });
    expect(prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0])).toEqual([expect.stringMatching(/FROM tbl_pets/)]);
    const row = prismaMock.tbl_appointments.create.mock.calls[0][0].data;
    expect(row).toMatchObject({ cli_id: CLINIC, apt_state: "ARRIVED", apt_walk_in: true, apt_urgent: true, apt_reason: "Cojea", apt_idempotency_key: KEY });
    expect(row.apt_end.getTime() - row.apt_start.getTime()).toBe(30 * MINUTE);
    expect(row.apt_arrived_at).toEqual(row.apt_start);
    // Ni cruces (findFirst) ni horario (tbl_clinic_hours): no reserva un hueco.
    expect(prismaMock.tbl_appointments.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.tbl_clinic_hours.findMany).not.toHaveBeenCalled();
    expect(prismaMock.tbl_appointment_history.create.mock.calls[0][0].data).toMatchObject({ aph_action: "CREATE", aph_state_to: "ARRIVED", aph_reason: "Llegó sin cita · urgente" });
    expect(result).toEqual({ message: "Llegada sin cita registrada.", aptId: row.apt_id });
  });

  it("rechaza una mascota fallecida y un veterinario sin tarjeta", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, sta_id: 1, pet_deceased_at: new Date("2026-01-01") });
    await expect(service.walkInAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", reason: "Cojea", ctx })).rejects.toMatchObject({
      message: "La mascota falleció: no admite citas.",
    });
    prismaMock.tbl_users.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, sta_id: 1, use_professional_card: null });
    await expect(service.walkInAppointment({ petId: PET, vetId: VET, type: "CONSULTATION", reason: "Cojea", ctx })).rejects.toMatchObject({ statusCode: 400 });
    expect(prismaMock.tbl_appointments.create).not.toHaveBeenCalled();
  });
});

describe("sala del día (ADR-0022, decisión 5)", () => {
  const room = (id, extra) => ({
    ...appointment({ apt_id: testId(id) }),
    vet_user: { use_name: "Vera", use_lastname: "Vet" },
    tbl_pets: { pet_name: `Mascota ${id}`, pet_record_number: id, own_id: testId(80), tbl_owners: { own_name: "Ana", own_mobile: "300" } },
    attention_record: null,
    ...extra,
  });

  it("reparte las citas del día en cuatro columnas, con espera, orden y la marca de venta", async () => {
    const now = Date.now();
    prismaMock.tbl_appointments.findMany.mockResolvedValue([
      room(1, { apt_state: "CONFIRMED" }),
      room(2, { apt_state: "ARRIVED", apt_arrived_at: new Date(now - 20 * MINUTE) }),
      room(3, { apt_state: "ARRIVED", apt_arrived_at: new Date(now - 5 * MINUTE), apt_urgent: true, apt_walk_in: true }),
      room(4, { apt_state: "ATTENDED", clr_id_attention: testId(70), attention_record: { clr_state: "OPEN", clr_type: "CONSULTATION", clr_attended_at: new Date(now - 10 * MINUTE) } }),
      room(5, { apt_state: "ATTENDED", clr_id_attention: testId(71), attention_record: { clr_state: "CLOSED", clr_type: "CONSULTATION", clr_attended_at: new Date(now - HOUR) } }),
      room(6, { apt_state: "ATTENDED", clr_id_attention: testId(72), attention_record: { clr_state: "CLOSED", clr_type: "VACCINATION", clr_attended_at: new Date(now - HOUR) } }),
    ]);
    prismaMock.tbl_sale_lines.findMany.mockResolvedValue([{ clr_id: testId(71) }]);

    const result = await service.listWaitingRoom({ vetId: VET }, ctx);

    const where = prismaMock.tbl_appointments.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ cli_id: CLINIC, use_id_vet: VET, apt_state: { in: ["SCHEDULED", "CONFIRMED", "ARRIVED", "ATTENDED"] } });
    expect(where.apt_start.lt.getTime() - where.apt_start.gte.getTime()).toBe(24 * HOUR);
    expect(prismaMock.tbl_sale_lines.findMany.mock.calls[0][0].where).toEqual({
      clr_id: { in: [testId(71), testId(72)] },
      tbl_sales: { sal_state: { in: ["OPEN", "PAID"] } },
    });
    expect(result.upcoming.map((item) => item.aptId)).toEqual([testId(1)]);
    expect(result.waiting.map((item) => [item.aptId, item.urgent, item.walkIn])).toEqual([
      [testId(3), true, true],
      [testId(2), false, false],
    ]);
    expect(result.waiting[1].waitingMinutes).toBe(20);
    expect(result.inAttention).toEqual([expect.objectContaining({ aptId: testId(4), recordState: "OPEN", recordType: "CONSULTATION" })]);
    expect(result.attended.map((item) => [item.aptId, item.hasSale])).toEqual([
      [testId(5), true],
      [testId(6), false],
    ]);
    expect(result).toMatchObject({ waitingCount: 2, longestWaitMinutes: 20 });
    expect(result.upcoming[0].ownId).toBe(testId(80));
  });

  it("sala vacía: sin consulta de ventas y espera más larga en cero", async () => {
    prismaMock.tbl_appointments.findMany.mockResolvedValue([]);
    await expect(service.listWaitingRoom({}, ctx)).resolves.toMatchObject({ upcoming: [], waiting: [], inAttention: [], attended: [], waitingCount: 0, longestWaitMinutes: 0 });
    expect(prismaMock.tbl_sale_lines.findMany).not.toHaveBeenCalled();
  });
});
