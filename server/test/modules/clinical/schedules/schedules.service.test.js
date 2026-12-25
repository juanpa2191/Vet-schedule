import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/schedules/schedules.service.js");

const CLINIC = testId(900);
const ADMIN = testId(1);
const VET = testId(2);
const OTHER_VET = testId(4);
const KEY = "11111111-1111-4111-8111-111111111111";
const ctx = { useId: ADMIN, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const vetCtx = { ...ctx, useId: VET };
const time = (hhmm) => new Date(`1970-01-01T${hhmm}:00.000Z`);
const DAY_MS = 24 * 60 * 60 * 1000;

/** Una fecha futura "AAAA-MM-DD" que cae en lunes y no es festivo. */
const nextMonday = () => {
  const date = new Date(Date.now() + 2 * DAY_MS);
  while (date.getUTCDay() !== 1 || ["01-12", "03-23", "05-18", "06-08", "06-15", "06-29", "08-17", "10-12", "11-02", "11-16"].includes(date.toISOString().slice(5, 10))) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota", cli_hours_reviewed_at: null });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-1", use_name: "Vera", use_lastname: "Vet" });
  prismaMock.tbl_clinic_hours.findMany.mockResolvedValue([
    { chr_weekday: 1, chr_open: time("08:00"), chr_close: time("12:00") },
    { chr_weekday: 1, chr_open: time("14:00"), chr_close: time("18:00") },
  ]);
  prismaMock.tbl_vet_hours.findMany.mockResolvedValue([]);
  prismaMock.tbl_clinic_closures.findMany.mockResolvedValue([]);
  prismaMock.tbl_vet_absences.findMany.mockResolvedValue([]);
  prismaMock.tbl_appointments.findMany.mockResolvedValue([]);
  prismaMock.tbl_clinic_hours.createMany.mockResolvedValue({ count: 2 });
  prismaMock.tbl_clinic_closures.findUnique.mockResolvedValue(null);
  prismaMock.tbl_vet_absences.findUnique.mockResolvedValue(null);
});

describe("horario de la clínica (ADR-0019)", () => {
  it("guardar reemplaza los tramos bajo el bloqueo de la clínica, marca el horario como revisado y deja bitácora", async () => {
    const hours = [{ weekday: 1, open: "09:00", close: "17:00" }, { weekday: 8, open: "09:00", close: "12:00" }];
    await expect(service.saveClinicHours({ hours, ctx })).resolves.toEqual({ message: "Horario de la clínica guardado." });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/tbl_clinics/);
    expect(prismaMock.tbl_clinic_hours.deleteMany).toHaveBeenCalledWith({ where: { cli_id: CLINIC } });
    expect(prismaMock.tbl_clinic_hours.createMany.mock.calls[0][0].data.map((row) => row.chr_weekday)).toEqual([1, 8]);
    expect(prismaMock.tbl_clinics.update.mock.calls[0][0].data).toMatchObject({ cli_update_by: ADMIN, cli_hours_reviewed_at: expect.any(Date) });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data[0]).toMatchObject({ aud_entity: "HORARIO_CLINICA", aud_field: "horario" });
  });

  it("no se guarda un horario sin tramos en la semana (solo festivos tampoco)", async () => {
    expect(() => service.saveClinicHours({ hours: [{ weekday: 8, open: "09:00", close: "12:00" }], ctx })).toThrow("La clínica necesita al menos un tramo de atención en la semana.");
  });

  it("un cierre en una fecha pasada se rechaza; uno de un tramo guarda sus horas", async () => {
    await expect(service.createClosure({ date: "2020-01-01", reason: "Inventario", ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 400 });
    const date = nextMonday();
    await service.createClosure({ date, open: "14:00", close: "16:00", reason: "Capacitación", ctx, idempotencyKey: KEY });
    expect(prismaMock.tbl_clinic_closures.create.mock.calls[0][0].data).toMatchObject({ cli_id: CLINIC, ccl_open: time("14:00"), ccl_close: time("16:00"), ccl_reason: "Capacitación" });
    expect(() => service.createClosure({ date, open: "14:00", reason: "Sin fin", ctx, idempotencyKey: KEY })).toThrow(/la de fin/);
  });
});

describe("disponibilidad del veterinario", () => {
  it("con solo editOwn, un veterinario no cambia el horario de otro", () => {
    expect(() => service.saveVetHours({ vetId: OTHER_VET, hours: [], ctx: vetCtx, canEditAnyVet: false })).toThrow("Solo puedes cambiar tu propio horario y tus ausencias.");
  });

  it("su propio horario se guarda bajo su bloqueo; vacío vuelve al de la clínica", async () => {
    await expect(service.saveVetHours({ vetId: VET, hours: [], ctx: vetCtx, canEditAnyVet: false })).resolves.toEqual({ message: "El veterinario atiende en el horario de la clínica." });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/tbl_users/);
    expect(prismaMock.tbl_vet_hours.createMany).not.toHaveBeenCalled();
  });

  it("una ausencia termina después de empezar, en el futuro y dura hasta 365 días", () => {
    const now = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    expect(() => service.createAbsence({ vetId: VET, start: iso(now + DAY_MS), end: iso(now), reason: "Vacaciones", ctx, canEditAnyVet: true })).toThrow("La ausencia debe terminar después de empezar.");
    expect(() => service.createAbsence({ vetId: VET, start: iso(now - 3 * DAY_MS), end: iso(now - DAY_MS), reason: "Vacaciones", ctx, canEditAnyVet: true })).toThrow(/ya terminó/);
    expect(() => service.createAbsence({ vetId: VET, start: iso(now), end: iso(now + 400 * DAY_MS), reason: "Vacaciones", ctx, canEditAnyVet: true })).toThrow(/365 días/);
  });

  it("borrar la ausencia de otro veterinario sin editVet: 403", async () => {
    prismaMock.tbl_vet_absences.findFirst.mockResolvedValue({ use_id_vet: OTHER_VET });
    await expect(service.deleteAbsence({ vabId: testId(70), ctx: vetCtx, canEditAnyVet: false })).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("validación de la agenda y horas libres", () => {
  it("assertWithinSchedule: entre tramos, 409 con el horario de ese día", async () => {
    const date = nextMonday();
    const start = new Date(`${date}T17:30:00.000Z`); // 12:30 en Bogotá
    const end = new Date(`${date}T18:00:00.000Z`);
    await expect(service.assertWithinSchedule(prismaMock, { vetId: VET, start, end }, ctx)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("de 8:00 a 12:00 y de 14:00 a 18:00"),
    });
    await expect(service.assertWithinSchedule(prismaMock, { vetId: VET, start, end, outsideHours: true }, ctx)).resolves.toBeUndefined();
  });

  it("assertWithinSchedule: el 25 de diciembre es festivo y la clínica no atiende", async () => {
    const start = new Date("2026-12-25T15:00:00.000Z");
    const end = new Date("2026-12-25T15:30:00.000Z");
    await expect(service.assertWithinSchedule(prismaMock, { vetId: VET, start, end }, ctx)).rejects.toMatchObject({ message: "El 25 dic 2026 es festivo (Navidad) y la clínica no atiende." });
  });

  it("horas libres en pasos de 15 minutos sin las citas activas del veterinario", async () => {
    const date = nextMonday();
    prismaMock.tbl_appointments.findMany.mockResolvedValue([{ apt_start: new Date(`${date}T13:00:00.000Z`), apt_end: new Date(`${date}T13:30:00.000Z`) }]);
    const slots = await service.listFreeSlots({ vetId: VET, date, minutes: 30 }, ctx);
    expect(slots[0]).toEqual({ start: `${date}T13:30:00.000Z`, end: `${date}T14:00:00.000Z`, label: "08:30" });
    expect(slots.map((slot) => slot.label)).not.toContain("08:00");
    expect(slots.map((slot) => slot.label)).not.toContain("12:00");
    expect(slots.at(-1).label).toBe("17:30");
  });

  it("citas que ya no caben en el horario se listan con su motivo", async () => {
    const date = nextMonday();
    prismaMock.tbl_appointments.findMany.mockResolvedValue([
      { apt_id: testId(60), apt_start: new Date(`${date}T23:00:00.000Z`), apt_end: new Date(`${date}T23:30:00.000Z`), use_id_vet: VET, vet_user: { use_name: "Vera", use_lastname: "Vet" }, tbl_pets: { pet_name: "Luna" } },
      { apt_id: testId(61), apt_start: new Date(`${date}T14:00:00.000Z`), apt_end: new Date(`${date}T14:30:00.000Z`), use_id_vet: VET, vet_user: { use_name: "Vera", use_lastname: "Vet" }, tbl_pets: { pet_name: "Toby" } },
    ]);
    const list = await service.listOutOfSchedule(ctx);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ aptId: testId(60), petName: "Luna", problem: expect.stringMatching(/^La clínica atiende el/) });
  });
});
