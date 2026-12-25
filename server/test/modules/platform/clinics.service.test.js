// Clínicas de la plataforma (ADR-0015, decisión 4).
import { jest } from "@jest/globals";
import bcrypt from "bcryptjs";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../src/modules/platform/clinics/clinics.service.js");
const { PLATFORM_CLINIC_ID, PLATFORM_ONLY_PERMISSION_IDS, BASE_VACCINES } = await import("../../../src/common/constants/platform.constants.js");

const ctx = { useId: testId(1), cliId: PLATFORM_CLINIC_ID, ip: "::1", operationId: "op" };
const KEY = "0b6c3f6e-1b7a-4c1e-9f1e-2a3b4c5d6e7f";
const fields = {
  name: "Clínica Norte",
  taxId: "900123456-8",
  address: "Cra 1",
  city: "Medellín",
  phone: "3001234567",
  email: "",
  timezone: "America/Bogota",
};
const admin = { adminName: "Ana", adminLastname: "Norte", adminEmail: "ana@norte.co" };

describe("createClinic", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(null);
    prismaMock.tbl_users.findFirst.mockResolvedValue(null);
    prismaMock.tbl_clinics.create.mockResolvedValue({});
    prismaMock.tbl_profiles.create.mockResolvedValue({});
    prismaMock.tbl_profile_permissions.createMany.mockResolvedValue({ count: 1 });
    prismaMock.tbl_vaccines.createMany.mockResolvedValue({ count: 5 });
    prismaMock.tbl_users.create.mockResolvedValue({});
  });

  it("crea la clínica, sus tres perfiles base, sus vacunas y el primer administrador con contraseña temporal", async () => {
    const result = await service.createClinic({ ...fields, ...admin, ctx, idempotencyKey: KEY });
    expect(result).toMatchObject({ message: "Clínica creada.", cliId: expect.any(String), adminEmail: "ana@norte.co", temporaryPassword: expect.any(String) });

    const clinic = prismaMock.tbl_clinics.create.mock.calls[0][0].data;
    expect(clinic).toMatchObject({ cli_id: result.cliId, cli_name: "Clínica Norte", cli_email: null, cli_idempotency_key: KEY, sta_id: 1, cli_create_by: testId(1) });

    const profiles = prismaMock.tbl_profiles.create.mock.calls.map((call) => call[0].data);
    expect(profiles.map((p) => p.pro_base_key)).toEqual(["ADMIN", "VET", "AUX"]);
    expect(profiles.every((p) => p.cli_id === result.cliId)).toBe(true);

    const granted = prismaMock.tbl_profile_permissions.createMany.mock.calls.flatMap((call) => call[0].data.map((row) => row.per_id));
    expect(granted.filter((perId) => PLATFORM_ONLY_PERMISSION_IDS.includes(perId))).toEqual([]);

    const vaccines = prismaMock.tbl_vaccines.createMany.mock.calls[0][0].data;
    expect(vaccines).toHaveLength(BASE_VACCINES.length);
    expect(vaccines.every((v) => v.cli_id === result.cliId)).toBe(true);

    // Horario inicial (ADR-0019, decisión 7): lunes a viernes 8–18 y sábado 8–12.
    const hours = prismaMock.tbl_clinic_hours.createMany.mock.calls[0][0].data;
    expect(hours.map((h) => h.chr_weekday)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(hours.every((h) => h.cli_id === result.cliId)).toBe(true);

    const user = prismaMock.tbl_users.create.mock.calls[0][0].data;
    expect(user).toMatchObject({ use_email: "ana@norte.co", cli_id: result.cliId, pro_id: profiles[0].pro_id, use_must_change_password: true });
    expect(await bcrypt.compare(result.temporaryPassword, user.use_password)).toBe(true);
  });

  it("correo ya usado en cualquier clínica: 409 y no crea nada", async () => {
    prismaMock.tbl_users.findFirst.mockResolvedValue({ use_id: testId(9) });
    await expect(service.createClinic({ ...fields, ...admin, ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.tbl_clinics.create).not.toHaveBeenCalled();
  });

  it("reintento con la misma clave: devuelve la clínica sin crear otra ni repetir la contraseña", async () => {
    const { payloadHash } = await import("../../../src/common/services/idempotency.service.js");
    const payload = { cli_name: "Clínica Norte", cli_tax_id: "900123456-8", cli_address: "Cra 1", cli_city: "Medellín", cli_phone: "3001234567", cli_email: null, cli_timezone: "America/Bogota", ...admin };
    prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_id: testId(7), cli_create_by: testId(1), cli_idempotency_hash: payloadHash(payload) });
    const result = await service.createClinic({ ...fields, ...admin, ctx, idempotencyKey: KEY });
    expect(result).toEqual({ message: expect.any(String), cliId: testId(7) });
    expect(prismaMock.tbl_clinics.create).not.toHaveBeenCalled();
  });
});

describe("editar y suspender", () => {
  beforeEach(() => jest.clearAllMocks());

  it("la clínica Plataforma no se edita ni se suspende: 404", async () => {
    await expect(service.updateClinic({ cliId: PLATFORM_CLINIC_ID, ...fields, ctx })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.changeStatusClinic({ cliId: PLATFORM_CLINIC_ID, staId: 2, ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("suspender cierra las sesiones de sus usuarios y lo deja en la bitácora", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_id: testId(7), sta_id: 1 });
    prismaMock.tbl_clinics.update.mockResolvedValue({});
    prismaMock.tbl_sessions.deleteMany.mockResolvedValue({ count: 3 });
    await expect(service.changeStatusClinic({ cliId: testId(7), staId: 2, ctx })).resolves.toMatchObject({ message: expect.stringContaining("suspendida") });
    expect(prismaMock.tbl_sessions.deleteMany).toHaveBeenCalledWith({ where: { tbl_users: { is: { cli_id: testId(7) } } } });
    expect(prismaMock.tbl_audit_log.createMany).toHaveBeenCalled();
  });

  it("reactivar no toca las sesiones", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_id: testId(7), sta_id: 2 });
    prismaMock.tbl_clinics.update.mockResolvedValue({});
    await service.changeStatusClinic({ cliId: testId(7), staId: 1, ctx });
    expect(prismaMock.tbl_sessions.deleteMany).not.toHaveBeenCalled();
  });

  it("clínica eliminada o inexistente: 404", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(null);
    await expect(service.updateClinic({ cliId: testId(8), ...fields, ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("el listado nunca trae la clínica Plataforma ni las eliminadas", async () => {
    prismaMock.tbl_clinics.findMany.mockResolvedValue([]);
    prismaMock.tbl_clinics.count.mockResolvedValue(0);
    prismaMock.tbl_clinics.groupBy.mockResolvedValue([]);
    await service.paginationClinics({ page: 1 });
    expect(prismaMock.tbl_clinics.findMany.mock.calls[0][0].where).toEqual({ cli_id: { not: PLATFORM_CLINIC_ID }, sta_id: { not: 3 } });
  });
});
