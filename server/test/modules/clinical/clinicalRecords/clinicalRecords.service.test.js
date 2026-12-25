import { jest } from "@jest/globals";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/clinicalRecords/clinicalRecords.service.js");

const CLINIC = testId(900);
const VET = testId(2);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const record = (extra = {}) => ({ clr_id: testId(70), cli_id: CLINIC, pet_id: testId(50), clr_type: "CONSULTATION", clr_state: "OPEN", use_id_vet: VET, ...extra });
const pet = (extra = {}) => ({ cli_id: CLINIC, sta_id: 1, pet_birth_date: new Date("2020-05-01T00:00:00Z"), pet_deceased_at: null, ...extra });
// Las funciones para subtipos reciben el tx: una copia del mock, como la que entrega $transaction.
const tx = () => ({ ...prismaMock });

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-55" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue(pet());
});

describe("createClinicalRecord (ADR-0009, para los subtipos)", () => {
  it("crea en OPEN con historial CREATE y bitácora del mismo id de operación", async () => {
    const clrId = await service.createClinicalRecord(tx(), { petId: testId(50), type: "CONSULTATION", attendedAt: "2026-12-01T15:00:00Z", vetId: VET }, ctx, { clr_idempotency_key: "k" });
    expect(prismaMock.tbl_clinical_records.create.mock.calls[0][0].data).toMatchObject({ clr_id: clrId, cli_id: CLINIC, clr_state: "OPEN", sta_id: 1, clr_idempotency_key: "k" });
    expect(prismaMock.tbl_clinical_record_history.create.mock.calls[0][0].data).toMatchObject({ clr_id: clrId, crh_action: "CREATE", crh_state_to: "OPEN", crh_operation_id: "op-1" });
    expect(prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data[0]).toMatchObject({ aud_operation_id: "op-1", aud_entity: "REGISTRO_CLINICO" });
  });

  it("rechaza una atención futura, anterior al nacimiento o posterior al fallecimiento (DOM-10)", async () => {
    const input = { petId: testId(50), type: "CONSULTATION", vetId: VET };
    await expect(service.createClinicalRecord(tx(), { ...input, attendedAt: "2999-01-01T00:00:00Z" }, ctx)).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.createClinicalRecord(tx(), { ...input, attendedAt: "2019-01-01T12:00:00Z" }, ctx)).rejects.toMatchObject({ statusCode: 400 });
    prismaMock.tbl_pets.findUnique.mockResolvedValue(pet({ pet_deceased_at: new Date("2026-06-01T00:00:00Z") }));
    await expect(service.createClinicalRecord(tx(), { ...input, attendedAt: "2026-06-02T15:00:00Z" }, ctx)).rejects.toMatchObject({ message: expect.stringContaining("falleció") });
    // El día del fallecimiento, en la hora local de la clínica, todavía se puede registrar.
    await expect(service.createClinicalRecord(tx(), { ...input, attendedAt: "2026-06-02T03:00:00Z" }, ctx)).resolves.toEqual(expect.any(String));
  });

  it("una mascota de otra clínica o un veterinario de otra clínica responden 400", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValueOnce(pet({ cli_id: testId(901) }));
    await expect(service.createClinicalRecord(tx(), { petId: testId(50), type: "VACCINATION", attendedAt: "2026-12-01T15:00:00Z", vetId: VET }, ctx)).rejects.toMatchObject({ message: "La mascota no existe." });
    prismaMock.tbl_users.findUnique.mockResolvedValueOnce({ cli_id: testId(901), sta_id: 1 });
    await expect(service.createClinicalRecord(tx(), { petId: testId(50), type: "VACCINATION", attendedAt: "2026-12-01T15:00:00Z", vetId: VET }, ctx)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("transitionClinicalRecord", () => {
  it("cerrar: solo el responsable con tarjeta (DOM-09) y llena fecha y autor de cierre (DOM-05)", async () => {
    await expect(service.transitionClinicalRecord(tx(), record(), "close", ctx)).resolves.toBe("CLOSED");
    expect(prismaMock.tbl_clinical_records.update.mock.calls[0][0].data).toMatchObject({ clr_state: "CLOSED", clr_closed_by: VET, clr_closed_at: expect.any(Date) });
    prismaMock.tbl_users.findUnique.mockResolvedValueOnce({ use_professional_card: null });
    await expect(service.transitionClinicalRecord(tx(), record(), "close", ctx)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.transitionClinicalRecord(tx(), record({ use_id_vet: testId(3) }), "close", ctx)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("corregir exige motivo y deja los campos del subtipo en la misma operación", async () => {
    await expect(service.transitionClinicalRecord(tx(), record({ clr_state: "CLOSED" }), "correct", ctx, { reason: "corto" })).rejects.toMatchObject({ statusCode: 400 });
    await service.transitionClinicalRecord(tx(), record({ clr_state: "CLOSED" }), "correct", ctx, {
      reason: "Peso mal digitado en la consulta",
      changes: [{ field: "con_weight_kg", oldValue: "40.000", newValue: "4.000" }],
    });
    const fields = prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data.map((row) => row.aud_field);
    expect(fields).toEqual(["clr_state", "motivo", "con_weight_kg"]);
    expect(prismaMock.tbl_clinical_record_history.create.mock.calls[0][0].data).toMatchObject({ crh_action: "CORRECT", crh_reason: "Peso mal digitado en la consulta" });
  });
});

describe("endpoints de la base", () => {
  it("anular un registro abierto o cerrado; uno anulado responde 409; de otra clínica, 404", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_state: "CLOSED" }));
    await expect(service.voidClinicalRecord({ clrId: testId(70), reason: "Se registró en la mascota equivocada", ctx })).resolves.toEqual({ message: "Registro anulado." });
    expect(prismaMock.tbl_clinical_records.update.mock.calls[0][0].data).toMatchObject({ clr_state: "VOIDED", clr_voided_by: VET, clr_void_reason: "Se registró en la mascota equivocada" });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_clinical_records/);
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_state: "VOIDED" }));
    await expect(service.voidClinicalRecord({ clrId: testId(70), reason: "Se registró en la mascota equivocada", ctx })).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ cli_id: testId(901) }));
    await expect(service.voidClinicalRecord({ clrId: testId(70), reason: "Se registró en la mascota equivocada", ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("el detalle agrupa los cambios de la bitácora por operación bajo cada fila del historial", async () => {
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValue({ ...record({ clr_state: "CLOSED" }), vet_user: { use_name: "Vera", use_lastname: "Vet" } });
    prismaMock.tbl_clinical_record_history.findMany.mockResolvedValue([
      { crh_id: "h1", crh_action: "CREATE", crh_state_from: null, crh_state_to: "OPEN", crh_reason: null, crh_operation_id: "op-a", crh_create_at: new Date() },
      { crh_id: "h2", crh_action: "CORRECT", crh_state_from: "CLOSED", crh_state_to: "CLOSED", crh_reason: "Peso mal digitado", crh_operation_id: "op-b", crh_create_at: new Date() },
    ]);
    prismaMock.tbl_audit_log.findMany.mockResolvedValue([
      { aud_operation_id: "op-a", aud_field: "clr_type", aud_old_value: null, aud_new_value: "CONSULTATION" },
      { aud_operation_id: "op-b", aud_field: "con_weight_kg", aud_old_value: "40.000", aud_new_value: "4.000" },
    ]);
    const detail = await service.getClinicalRecord(testId(70), ctx);
    expect(prismaMock.tbl_clinical_records.findFirst.mock.calls[0][0].where).toEqual({ clr_id: testId(70), cli_id: CLINIC });
    expect(detail.vetName).toBe("Vera Vet");
    expect(detail.allowedActions).toEqual(["correct", "void"]);
    expect(detail.history[1]).toMatchObject({ action: "CORRECT", reason: "Peso mal digitado", changes: [{ field: "con_weight_kg", oldValue: "40.000", newValue: "4.000" }] });
  });

  it("lo editado mientras estaba abierto aparece como EDIT, con su autor, en orden de tiempo", async () => {
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValue(record());
    prismaMock.tbl_clinical_record_history.findMany.mockResolvedValue([
      { crh_id: "h1", crh_action: "CREATE", crh_state_from: null, crh_state_to: "OPEN", crh_reason: null, crh_operation_id: "op-a", crh_create_at: new Date("2026-12-01T10:00:00Z") },
    ]);
    prismaMock.tbl_audit_log.findMany.mockResolvedValue([
      { aud_operation_id: "op-a", aud_field: "clr_type", aud_old_value: null, aud_new_value: "CONSULTATION", aud_create_at: new Date("2026-12-01T10:00:00Z"), use_id: VET },
      { aud_operation_id: "op-e", aud_field: "con_weight_kg", aud_old_value: null, aud_new_value: "12.500", aud_create_at: new Date("2026-12-01T11:00:00Z"), use_id: VET },
    ]);
    prismaMock.tbl_users.findMany.mockResolvedValue([{ use_id: VET, use_name: "Vera", use_lastname: "Vet" }]);
    const detail = await service.getClinicalRecord(testId(70), ctx);
    expect(detail.history.map((entry) => entry.action)).toEqual(["CREATE", "EDIT"]);
    expect(detail.history[1]).toMatchObject({ createdByName: "Vera Vet", changes: [{ field: "con_weight_kg", oldValue: null, newValue: "12.500" }] });
  });

  it("los cambios se leen con nombres: la mascota y el veterinario, no sus ids", async () => {
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValue(record());
    prismaMock.tbl_clinical_record_history.findMany.mockResolvedValue([
      { crh_id: "h1", crh_action: "CREATE", crh_state_from: null, crh_state_to: "OPEN", crh_reason: null, crh_operation_id: "op-a", crh_create_at: new Date("2026-12-01T10:00:00Z") },
    ]);
    prismaMock.tbl_audit_log.findMany.mockResolvedValue([
      { aud_operation_id: "op-a", aud_field: "pet_id", aud_old_value: null, aud_new_value: testId(50), aud_create_at: new Date("2026-12-01T10:00:00Z"), use_id: VET },
      { aud_operation_id: "op-a", aud_field: "use_id_vet", aud_old_value: null, aud_new_value: VET, aud_create_at: new Date("2026-12-01T10:00:00Z"), use_id: VET },
    ]);
    prismaMock.tbl_pets.findMany.mockResolvedValue([{ pet_id: testId(50), pet_name: "Luna", pet_record_number: 7 }]);
    prismaMock.tbl_users.findMany.mockResolvedValue([{ use_id: VET, use_name: "Vera", use_lastname: "Vet" }]);
    const detail = await service.getClinicalRecord(testId(70), ctx);
    expect(detail.history[0].changes).toEqual([
      expect.objectContaining({ field: "pet_id", kind: "reference", newText: "Luna (HC 7)" }),
      expect.objectContaining({ field: "use_id_vet", kind: "reference", newText: "Vera Vet" }),
    ]);
  });

  it("mis registros abiertos: los del veterinario de la sesión, en elaboración, de su clínica", async () => {
    prismaMock.tbl_clinical_records.findMany.mockResolvedValue([]);
    await service.getMyOpenClinicalRecords(ctx);
    expect(prismaMock.tbl_clinical_records.findMany.mock.calls[0][0].where).toEqual({ cli_id: CLINIC, use_id_vet: VET, clr_state: "OPEN" });
  });
});

describe("veterinarios responsables (ADR-0011, decisión 5)", () => {
  it("lista los usuarios activos de la clínica con tarjeta profesional", async () => {
    prismaMock.tbl_users.findMany.mockResolvedValue([{ use_id: VET, use_name: "Vera", use_lastname: "Vet" }]);
    await expect(service.getVetsSelect(ctx)).resolves.toEqual([{ value: VET, label: "Vera Vet" }]);
    expect(prismaMock.tbl_users.findMany.mock.calls[0][0].where).toEqual({ cli_id: CLINIC, sta_id: 1, use_professional_card: { not: null } });
  });
});
