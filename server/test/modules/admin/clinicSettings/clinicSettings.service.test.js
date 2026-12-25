import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/admin/clinicSettings/clinicSettings.service.js");

const CLINIC = testId(900);
const ctx = { useId: testId(1), cliId: CLINIC, ip: "::1", operationId: "op" };
const clinic = (extra = {}) => ({
  cli_id: CLINIC,
  cli_name: "Clínica",
  cli_tax_id: "900123456-8",
  cli_address: "Calle 1",
  cli_city: "Medellín",
  cli_phone: "6044445555",
  cli_email: null,
  cli_timezone: "America/Bogota",
  cli_inventory_expiry_days: 60,
  ...extra,
});
const input = { name: "Clínica", taxId: "900123456-8", address: "Calle 1", city: "Medellín", phone: "6044445555", email: "", timezone: "America/Bogota" };

beforeEach(() => jest.clearAllMocks());

describe("clinicSettings.service (ADR-0005)", () => {
  it("consulta solo la clínica de la sesión", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue({ ...clinic(), cli_update_at: null, updated_by_user: null });
    const dto = await service.getClinicSettings(ctx);
    expect(prismaMock.tbl_clinics.findUnique.mock.calls[0][0].where).toEqual({ cli_id: CLINIC });
    expect(dto).toMatchObject({ cliId: CLINIC, taxId: "900123456-8", timezone: "America/Bogota" });
  });

  it("edita bloqueando primero la clínica de la sesión y audita solo lo que cambió", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(clinic());
    prismaMock.tbl_clinics.update.mockResolvedValue({});
    await expect(service.saveClinicSettings({ ...input, city: "Envigado", ctx })).resolves.toEqual({ message: "Datos de la clínica actualizados." });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_clinics .* FOR UPDATE/);
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][1]).toBe(CLINIC);
    expect(prismaMock.tbl_clinics.update.mock.calls[0][0]).toMatchObject({ where: { cli_id: CLINIC }, data: { cli_city: "Envigado", cli_update_by: ctx.useId } });
    const rows = prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ aud_entity: "CLINICA", aud_field: "cli_city", aud_old_value: "Medellín", aud_new_value: "Envigado" });
  });

  it("sin cambios no escribe ni audita", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(clinic());
    await expect(service.saveClinicSettings({ ...input, ctx })).resolves.toEqual({ message: "No había cambios." });
    expect(prismaMock.tbl_clinics.update).not.toHaveBeenCalled();
    expect(prismaMock.tbl_audit_log.createMany).not.toHaveBeenCalled();
  });

  it("cambia los días para \"por vencer\" del inventario y sin ellos conserva los que tenía (ADR-0016)", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(clinic());
    prismaMock.tbl_clinics.update.mockResolvedValue({});
    await service.saveClinicSettings({ ...input, inventoryExpiryDays: 90, ctx });
    expect(prismaMock.tbl_clinics.update.mock.calls[0][0].data.cli_inventory_expiry_days).toBe(90);
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data[0]).toMatchObject({ aud_field: "cli_inventory_expiry_days", aud_old_value: "60", aud_new_value: "90" });

    jest.clearAllMocks();
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(clinic());
    await expect(service.saveClinicSettings({ ...input, ctx })).resolves.toEqual({ message: "No había cambios." });
  });

  it("cambia los días de la próxima desparasitación y sin ellos conserva los que tenía (ADR-0021)", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue({ ...clinic(), cli_deworm_internal_days: 90, cli_deworm_external_days: 30 });
    prismaMock.tbl_clinics.update.mockResolvedValue({});
    await service.saveClinicSettings({ ...input, dewormInternalDays: 120, ctx });
    expect(prismaMock.tbl_clinics.update.mock.calls[0][0].data).toMatchObject({ cli_deworm_internal_days: 120, cli_deworm_external_days: 30 });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data.map((row) => row.aud_field)).toEqual(["cli_deworm_internal_days"]);
  });

  it("clínica inexistente: 404", async () => {
    prismaMock.tbl_clinics.findUnique.mockResolvedValue(null);
    await expect(service.saveClinicSettings({ ...input, ctx })).rejects.toMatchObject({ statusCode: 404 });
  });
});
