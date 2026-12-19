import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/prescriptions/prescriptions.service.js");
const terms = await import("../../../../src/modules/clinical/prescriptions/prescriptionsTerms.js");
const { savePrescriptionSchema } = await import("../../../../src/modules/clinical/prescriptions/prescriptions.validation.js");

const CLINIC = testId(900);
const VET = testId(2);
const PET = testId(50);
const CONSULTATION = testId(71);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const ATTENDED = "2026-12-10T15:00:00.000Z";
const ITEM = { drug: "Amoxicilina 250 mg", dose: "1 tableta", frequency: "cada 12 horas", duration: "7 días", quantity: 14 };
const itemRow = (extra = {}) => ({ pri_order: 1, pri_drug: "Amoxicilina 250 mg", pri_presentation: null, pri_dose: "1 tableta", pri_route: null, pri_frequency: "cada 12 horas", pri_duration: "7 días", pri_quantity: 14, pri_instructions: null, ...extra });
const record = (extra = {}) => ({ clr_id: testId(70), cli_id: CLINIC, pet_id: PET, clr_type: "PRESCRIPTION", clr_state: "OPEN", use_id_vet: VET, clr_attended_at: new Date(ATTENDED), ...extra });
const prescription = (extra = {}) => ({ clr_id: testId(70), cli_id: CLINIC, prs_number: 7, clr_id_consultation: null, prs_diagnosis: "Otitis", prs_notes: null, ...extra });

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota", cli_name: "Clínica", cli_tax_id: "900123456-7", cli_address: "Calle 1", cli_city: "Medellín", cli_phone: "6041234567", cli_email: null });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-55" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, pet_birth_date: null, pet_deceased_at: null });
  prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record());
  prismaMock.tbl_prescriptions.findUnique.mockResolvedValue(prescription());
  prismaMock.tbl_prescription_items.findMany.mockResolvedValue([itemRow()]);
  prismaMock.tbl_prescriptions.aggregate.mockResolvedValue({ _max: { prs_number: 6 } });
  prismaMock.tbl_user_signatures.findUnique.mockResolvedValue({ usg_id: testId(80) });
});

describe("reglas de la fórmula (ADR-0012)", () => {
  it("cada medicamento con medicamento, dosis, frecuencia y duración; cantidad entera positiva", async () => {
    const errors = await runSchema(savePrescriptionSchema, { petId: PET, items: [{ drug: "Amoxicilina", dose: "", frequency: "c/12h", quantity: 0 }] });
    expect(errors).toEqual(expect.arrayContaining(["Falta la dosis en un medicamento.", "Falta la duración en un medicamento.", "La cantidad es un entero de 1 a 9999."]));
    expect(await runSchema(savePrescriptionSchema, { petId: PET, items: [ITEM] })).toEqual([]);
  });

  it("los ítems guardan su orden y los cambios se leen por posición", () => {
    const rows = terms.toItemRows([ITEM, { ...ITEM, drug: "Meloxicam" }]);
    expect(rows.map((row) => row.pri_order)).toEqual([1, 2]);
    expect(terms.itemLine(rows[0])).toBe("Amoxicilina 250 mg · 1 tableta · cada 12 horas · 7 días · cantidad 14");
    expect(terms.itemChanges([itemRow()], rows)).toEqual([{ field: "medicamento.2", oldValue: null, newValue: expect.stringContaining("Meloxicam") }]);
  });

  it("para cerrar falta un medicamento o la firma", () => {
    expect(terms.closeProblem({ itemCount: 0, hasSignature: true })).toBe("Para cerrar la fórmula falta al menos un medicamento.");
    expect(terms.closeProblem({ itemCount: 1, hasSignature: false })).toBe("Para cerrar una fórmula necesitas tu firma cargada en tu usuario.");
    expect(terms.closeProblem({ itemCount: 1, hasSignature: true })).toBeNull();
  });
});

describe("prescriptions.service (ADR-0012)", () => {
  it("crea con el siguiente número de la clínica, bloqueando clínica y mascota en ese orden", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null); // la clave no se usó antes
    const result = await service.savePrescription({ petId: PET, attendedAt: ATTENDED, diagnosis: " Otitis ", items: [ITEM], ctx, idempotencyKey: KEY });
    const locks = prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0]);
    expect(locks[0]).toMatch(/FROM tbl_clinics/);
    expect(locks[1]).toMatch(/FROM tbl_pets/);
    expect(prismaMock.tbl_prescriptions.aggregate.mock.calls[0][0].where).toEqual({ cli_id: CLINIC });
    const base = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    expect(prismaMock.tbl_prescriptions.create.mock.calls[0][0].data).toMatchObject({ clr_id: base.clr_id, cli_id: CLINIC, prs_number: 7, prs_diagnosis: "Otitis" });
    expect(prismaMock.tbl_prescription_items.createMany.mock.calls[0][0].data[0]).toMatchObject({ clr_id: base.clr_id, pri_order: 1, pri_drug: "Amoxicilina 250 mg", pri_quantity: 14 });
    expect(result).toEqual({ message: "Fórmula creada.", clrId: base.clr_id, number: 7 });
  });

  it("la consulta de origen es de la misma mascota y no está anulada", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null);
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, pet_id: testId(51), clr_type: "CONSULTATION", clr_state: "CLOSED" });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null); // tras el error, la clave sigue libre
    await expect(service.savePrescription({ petId: PET, consultationId: CONSULTATION, items: [ITEM], ctx, idempotencyKey: KEY })).rejects.toMatchObject({ statusCode: 400, message: "La consulta de origen no es de esta mascota." });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_id_consultation: null }));
    prismaMock.tbl_prescriptions.findUnique.mockResolvedValueOnce(prescription());
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, pet_id: PET, clr_type: "CONSULTATION", clr_state: "VOIDED" });
    await expect(service.savePrescription({ clrId: testId(70), consultationId: CONSULTATION, items: [ITEM], ctx })).rejects.toMatchObject({ message: "La consulta de origen está anulada." });
  });

  it("editar reemplaza los medicamentos y deja en la bitácora qué cambió", async () => {
    await expect(service.savePrescription({ clrId: testId(70), diagnosis: "Otitis", items: [ITEM, { ...ITEM, drug: "Meloxicam" }], ctx })).resolves.toEqual({ message: "Fórmula guardada." });
    expect(prismaMock.tbl_prescription_items.deleteMany).toHaveBeenCalledWith({ where: { clr_id: testId(70) } });
    expect(prismaMock.tbl_prescription_items.createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data.map((row) => row.aud_field)).toEqual(["medicamento.2"]);
  });

  it("cerrar exige un medicamento y la firma del responsable", async () => {
    prismaMock.tbl_prescription_items.findMany.mockResolvedValueOnce([]);
    await expect(service.closePrescription({ clrId: testId(70), ctx })).rejects.toMatchObject({ statusCode: 400, message: "Para cerrar la fórmula falta al menos un medicamento." });
    prismaMock.tbl_user_signatures.findUnique.mockResolvedValueOnce(null);
    await expect(service.closePrescription({ clrId: testId(70), ctx })).rejects.toMatchObject({ message: "Para cerrar una fórmula necesitas tu firma cargada en tu usuario." });
    await expect(service.closePrescription({ clrId: testId(70), ctx })).resolves.toEqual({ message: "Fórmula cerrada." });
    expect(prismaMock.tbl_clinical_records.update.mock.calls[0][0].data).toMatchObject({ clr_state: "CLOSED", clr_closed_by: VET });
  });

  it("corregir una cerrada conserva al menos un medicamento y va en la misma operación que el historial", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    await expect(service.correctPrescription({ clrId: testId(70), correctionReason: "Dosis mal escrita", diagnosis: "Otitis", items: [], ctx })).rejects.toMatchObject({ message: "La fórmula debe conservar al menos un medicamento." });
    await expect(service.correctPrescription({ clrId: testId(70), correctionReason: "Dosis mal escrita", diagnosis: "Otitis", items: [ITEM], ctx })).rejects.toMatchObject({ message: "No hay cambios para corregir." });
    await expect(service.correctPrescription({ clrId: testId(70), correctionReason: "Dosis mal escrita", diagnosis: "Otitis", items: [{ ...ITEM, dose: "2 tabletas" }], ctx })).resolves.toEqual({ message: "Fórmula corregida." });
    const audit = prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data;
    expect(audit.map((row) => row.aud_field)).toEqual(["clr_state", "motivo", "medicamento.1"]);
    expect(new Set(audit.map((row) => row.aud_operation_id))).toEqual(new Set(["op-1"]));
  });

  it("el PDF sale solo de una fórmula cerrada de la clínica, y dice si se corrigió", async () => {
    const pdfRecord = (extra = {}) => ({
      cli_id: CLINIC,
      clr_type: "PRESCRIPTION",
      clr_state: "CLOSED",
      clr_attended_at: new Date(ATTENDED),
      use_id_vet: VET,
      vet_user: { use_name: "Ana", use_lastname: "Vet", use_professional_card: "TP-55" },
      tbl_pets: { pet_name: "Toby", pet_record_number: 12, pet_sex: "M", tbl_species: { spe_name: "Canino" }, tbl_breeds: null, pet_breed_other: null, tbl_owners: { own_name: "Laura", own_document_type: "CC", own_document_number: "123", own_mobile: "+573001112233" } },
      tbl_prescriptions: { prs_number: 7, prs_diagnosis: "Otitis", prs_notes: null, tbl_prescription_items: [itemRow()] },
      tbl_clinical_record_history: [{ crh_create_at: new Date("2026-12-11T12:00:00Z") }],
      ...extra,
    });
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValueOnce(pdfRecord({ clr_state: "OPEN" }));
    await expect(service.getPrescriptionPdf(testId(70), ctx)).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValueOnce(null);
    await expect(service.getPrescriptionPdf(testId(70), ctx)).rejects.toMatchObject({ statusCode: 404 });
    prismaMock.tbl_clinical_records.findFirst.mockResolvedValueOnce(pdfRecord());
    prismaMock.tbl_user_signatures.findUnique.mockResolvedValueOnce(null);
    const { buffer, fileName } = await service.getPrescriptionPdf(testId(70), ctx);
    expect(prismaMock.tbl_clinical_records.findFirst.mock.calls.at(-1)[0].where).toEqual({ clr_id: testId(70), cli_id: CLINIC });
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(fileName).toBe("formula-7.pdf");
  });
});
