import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/consultations/consultations.service.js");
const terms = await import("../../../../src/modules/clinical/consultations/consultationsTerms.js");
const { saveConsultationSchema, correctConsultationSchema } = await import("../../../../src/modules/clinical/consultations/consultations.validation.js");

const CLINIC = testId(900);
const VET = testId(2);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const record = (extra = {}) => ({ clr_id: testId(70), cli_id: CLINIC, pet_id: testId(50), clr_type: "CONSULTATION", clr_state: "OPEN", use_id_vet: VET, clr_attended_at: new Date("2026-12-10T15:00:00Z"), ...extra });
const consultation = (extra = {}) => ({ clr_id: testId(70), con_reason: "Vómito", con_weight_kg: "12.500", con_presumptive_diagnosis: "Gastritis", con_final_diagnosis: null, ...extra });

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-55" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, pet_birth_date: null, pet_deceased_at: null });
  prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record());
  prismaMock.tbl_consultations.findUnique.mockResolvedValue(consultation());
  prismaMock.tbl_consultation_exams.findMany.mockResolvedValue([]);
});

describe("reglas de la consulta (ADR-0010)", () => {
  it("signos vitales en rangos físicamente posibles", async () => {
    expect(terms.isValidMeasure("12.5", { scale: 3, min: 0, max: 2000, exclusive: true })).toBe(true);
    expect(terms.isValidMeasure("0", { scale: 3, min: 0, max: 2000, exclusive: true })).toBe(false);
    expect(terms.isValidMeasure("38.55", { scale: 1, min: 25, max: 45 })).toBe(false);
    const errors = await runSchema(saveConsultationSchema, { petId: testId(50), temperatureC: "50.0", heartRate: 5, bodyCondition: 10, exams: [{ system: "SKIN", status: "NORMAL" }, { system: "SKIN", status: "ABNORMAL" }] });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("La temperatura está fuera del rango"),
        "La frecuencia cardiaca va de 10 a 400.",
        "La condición corporal va de 1 a 9.",
        "Un sistema aparece dos veces en el examen.",
      ])
    );
  });

  it("la medida se guarda y se compara con su escala, sin pasar por Number", () => {
    expect(terms.measureText("11.8", 3)).toBe("11.800");
    expect(terms.measureText("007.5", 1)).toBe("7.5");
    expect(terms.measureText({ toFixed: (scale) => (12.5).toFixed(scale) }, 3)).toBe("12.500");
    expect(terms.measureText("", 3)).toBeNull();
  });

  it("para cerrar falta motivo, peso o diagnóstico; dice exactamente qué", () => {
    expect(terms.closeMissing(consultation())).toEqual([]);
    expect(terms.closeMissingMessage(terms.closeMissing({}))).toBe("Para cerrar la consulta falta el motivo, el peso y un diagnóstico (presuntivo o final).");
  });

  it("los cambios incluyen columnas y sistemas del examen; un sistema no evaluado y sin nota no cuenta", () => {
    const changes = terms.consultationChanges(
      consultation(),
      { ...consultation(), con_weight_kg: "12.000" },
      [{ cex_system: "SKIN", cex_status: "NOT_EVALUATED", cex_notes: null }],
      [{ cex_system: "SKIN", cex_status: "ABNORMAL", cex_notes: "Alopecia" }]
    );
    expect(changes).toEqual([
      { field: "con_weight_kg", oldValue: "12.500", newValue: "12.000" },
      { field: "examen.SKIN", oldValue: null, newValue: "ABNORMAL: Alopecia" },
    ]);
  });

  it("el motivo de la corrección es aparte del motivo de la consulta", async () => {
    expect(await runSchema(correctConsultationSchema, { clrId: testId(70), reason: "Vómito", correctionReason: "corto" })).toContain(
      "El motivo de la corrección debe tener entre 10 y 500 caracteres."
    );
  });
});

describe("consultations.service (ADR-0010)", () => {
  it("crea el registro base y la consulta con los doce sistemas, bloqueando la mascota", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null); // la clave no se usó antes
    const result = await service.saveConsultation({ petId: testId(50), reason: "Vómito", weightKg: "12.500", exams: [{ system: "SKIN", status: "ABNORMAL", notes: "Alopecia" }], ctx, idempotencyKey: KEY });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_pets/);
    const base = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    expect(base).toMatchObject({ clr_type: "CONSULTATION", use_id_vet: VET, clr_idempotency_key: KEY });
    expect(prismaMock.tbl_consultations.create.mock.calls[0][0].data).toMatchObject({ clr_id: base.clr_id, clr_type: "CONSULTATION", con_reason: "Vómito", con_weight_kg: "12.500" });
    const exams = prismaMock.tbl_consultation_exams.createMany.mock.calls[0][0].data;
    expect(exams).toHaveLength(12);
    expect(exams.find((exam) => exam.cex_system === "SKIN")).toMatchObject({ cex_status: "ABNORMAL", cex_notes: "Alopecia" });
    expect(result).toEqual({ message: "Consulta creada.", clrId: base.clr_id });
  });

  it("el próximo control debe ser posterior a la atención", async () => {
    await expect(service.saveConsultation({ petId: testId(50), attendedAt: "2026-12-10T15:00:00.000Z", nextControlDate: "2026-12-10", ctx })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("editar: solo abierta y solo el responsable; sin cambios no escribe", async () => {
    await expect(service.saveConsultation({ clrId: testId(70), reason: "Vómito", weightKg: "12.500", presumptiveDiagnosis: "Gastritis", ctx })).resolves.toEqual({ message: "No había cambios." });
    expect(prismaMock.tbl_consultations.update).not.toHaveBeenCalled();
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_state: "CLOSED" }));
    await expect(service.saveConsultation({ clrId: testId(70), reason: "Otro", ctx })).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ use_id_vet: testId(3) }));
    await expect(service.saveConsultation({ clrId: testId(70), reason: "Otro", ctx })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("cerrar exige motivo, peso y diagnóstico, y firma el responsable", async () => {
    prismaMock.tbl_consultations.findUnique.mockResolvedValueOnce(consultation({ con_weight_kg: null }));
    await expect(service.closeConsultation({ clrId: testId(70), ctx })).rejects.toMatchObject({ statusCode: 400, message: "Para cerrar la consulta falta el peso." });
    await expect(service.closeConsultation({ clrId: testId(70), ctx })).resolves.toEqual({ message: "Consulta cerrada." });
    expect(prismaMock.tbl_clinical_records.update.mock.calls[0][0].data).toMatchObject({ clr_state: "CLOSED", clr_closed_by: VET });
  });

  it("corregir una cerrada: motivo, algo que cambie, y los campos en la misma operación que el historial", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    const same = { reason: "Vómito", weightKg: "12.500", presumptiveDiagnosis: "Gastritis" };
    await expect(service.correctConsultation({ clrId: testId(70), correctionReason: "Peso mal digitado", ...same, ctx })).rejects.toMatchObject({ message: "No hay cambios para corregir." });
    await expect(service.correctConsultation({ clrId: testId(70), correctionReason: "Peso mal digitado", ...same, weightKg: null, ctx })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.correctConsultation({ clrId: testId(70), correctionReason: "Peso mal digitado", ...same, weightKg: "1.250", ctx })).resolves.toEqual({ message: "Consulta corregida." });
    const audit = prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data;
    expect(audit.map((row) => row.aud_field)).toEqual(["clr_state", "motivo", "con_weight_kg"]);
    expect(new Set(audit.map((row) => row.aud_operation_id))).toEqual(new Set(["op-1"]));
    expect(prismaMock.tbl_clinical_record_history.create.mock.calls.at(-1)[0].data).toMatchObject({ crh_action: "CORRECT", crh_operation_id: "op-1" });
  });

  it("corregir una abierta responde 409 (se edita sin motivo); otro veterinario, 403", async () => {
    await expect(service.correctConsultation({ clrId: testId(70), correctionReason: "Peso mal digitado", weightKg: "1.250", ctx })).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_state: "CLOSED", use_id_vet: testId(3) }));
    await expect(service.correctConsultation({ clrId: testId(70), correctionReason: "Peso mal digitado", weightKg: "1.250", ctx })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("un registro de otro tipo responde 404 como consulta", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_type: "VACCINATION" }));
    await expect(service.closeConsultation({ clrId: testId(70), ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("la curva de peso usa solo consultas cerradas de la mascota en la clínica", async () => {
    prismaMock.tbl_clinical_records.findMany.mockResolvedValue([{ clr_id: "a", clr_attended_at: new Date("2026-01-01T00:00:00Z"), tbl_consultations: { con_weight_kg: "10.000" } }]);
    const curve = await service.getPetWeightHistory(testId(50), ctx);
    expect(prismaMock.tbl_clinical_records.findMany.mock.calls[0][0].where).toMatchObject({ cli_id: CLINIC, pet_id: testId(50), clr_state: "CLOSED", clr_type: "CONSULTATION" });
    expect(curve).toEqual([{ clrId: "a", attendedAt: new Date("2026-01-01T00:00:00Z"), weightKg: "10.000" }]);
  });
});
