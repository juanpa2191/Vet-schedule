import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/vaccinations/vaccinations.service.js");
const terms = await import("../../../../src/modules/clinical/vaccinations/vaccinationsTerms.js");
const { saveVaccinationSchema } = await import("../../../../src/modules/clinical/vaccinations/vaccinations.validation.js");

const CLINIC = testId(900);
const VET = testId(2);
const AUX = testId(3);
const DOG = testId(40);
const RABIES = testId(60);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const ATTENDED = "2026-12-10T15:00:00.000Z";
const record = (extra = {}) => ({ clr_id: testId(70), cli_id: CLINIC, pet_id: testId(50), clr_type: "VACCINATION", clr_state: "OPEN", use_id_vet: VET, clr_attended_at: new Date(ATTENDED), ...extra });
const vaccination = (extra = {}) => ({ clr_id: testId(70), vcn_id: RABIES, vac_vaccine_other: null, vac_laboratory: "Zoetis", vac_lot: "L-1", vac_lot_expiry: null, vac_next_dose_date: null, vac_notes: null, ...extra });

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }) => {
  const req = { body, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota" });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-55" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, spe_id: DOG, pet_birth_date: null, pet_deceased_at: null });
  prismaMock.tbl_vaccines.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, spe_id: DOG });
  prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record());
  prismaMock.tbl_vaccinations.findUnique.mockResolvedValue(vaccination());
});

describe("reglas de la vacunación (ADR-0011)", () => {
  it("la próxima dosis sugerida es la atención más los días de refuerzo", () => {
    expect(terms.suggestedNextDose("2026-12-10", 21)).toBe("2026-12-31");
    expect(terms.suggestedNextDose("2026-12-10", 365)).toBe("2027-12-10");
    expect(terms.suggestedNextDose("2026-12-10", null)).toBeNull();
  });

  it("lote vencido el día de aplicación y próxima dosis no posterior se rechazan", () => {
    expect(terms.dateProblem({ lotExpiry: "2026-12-09" }, "2026-12-10")).toBe("El lote estaba vencido el día de la aplicación.");
    expect(terms.dateProblem({ lotExpiry: "2026-12-10", nextDoseDate: "2026-12-10" }, "2026-12-10")).toBe("La fecha de próxima dosis debe ser posterior a la aplicación.");
    expect(terms.dateProblem({ lotExpiry: "2026-12-10", nextDoseDate: "2026-12-11" }, "2026-12-10")).toBeNull();
  });

  it("la vacuna sirve para la especie de la mascota o para cualquiera", () => {
    expect(terms.vaccineFitsSpecies({ spe_id: null }, DOG)).toBe(true);
    expect(terms.vaccineFitsSpecies({ spe_id: DOG }, DOG)).toBe(true);
    expect(terms.vaccineFitsSpecies({ spe_id: testId(41) }, DOG)).toBe(false);
  });

  it("vacuna del catálogo o escrita, una de las dos; lote hasta 40", async () => {
    const both = await runSchema(saveVaccinationSchema, { petId: testId(50), vaccineId: RABIES, vaccineOther: "Rabia", lot: "x".repeat(41) });
    expect(both).toEqual(expect.arrayContaining(["Elige la vacuna del catálogo o escribe su nombre: una de las dos.", "El lote admite hasta 40 caracteres."]));
    expect(await runSchema(saveVaccinationSchema, { petId: testId(50) })).toContain("Elige la vacuna del catálogo o escribe su nombre: una de las dos.");
    expect(await runSchema(saveVaccinationSchema, { petId: testId(50), vaccineOther: "Rabia" })).toEqual([]);
  });
});

describe("vaccinations.service (ADR-0011)", () => {
  it("el auxiliar registra nombrando al veterinario responsable; bloquea la mascota", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null); // la clave no se usó antes
    const result = await service.saveVaccination({ petId: testId(50), vetId: VET, attendedAt: ATTENDED, vaccineId: RABIES, lot: " L-9 ", nextDoseDate: "2027-12-10", ctx: { ...ctx, useId: AUX }, idempotencyKey: KEY });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_pets/);
    const base = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    expect(base).toMatchObject({ clr_type: "VACCINATION", use_id_vet: VET, clr_create_by: AUX, clr_state: "OPEN" });
    expect(prismaMock.tbl_vaccinations.create.mock.calls[0][0].data).toMatchObject({ clr_id: base.clr_id, clr_type: "VACCINATION", vcn_id: RABIES, vac_lot: "L-9", vac_next_dose_date: new Date("2027-12-10T00:00:00Z") });
    expect(result).toEqual({ message: "Vacunación registrada.", clrId: base.clr_id });
  });

  it("rechaza vacuna de otra especie, inactiva o de otra clínica", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, sta_id: 1, spe_id: testId(41) });
    await expect(service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineId: RABIES, ctx })).rejects.toMatchObject({ statusCode: 400, message: "La vacuna no es para la especie de la mascota." });
    prismaMock.tbl_vaccines.findUnique.mockResolvedValueOnce({ cli_id: testId(901), sta_id: 1, spe_id: null });
    await expect(service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineId: RABIES, ctx })).rejects.toMatchObject({ message: "La vacuna no existe o está inactiva." });
    expect(prismaMock.tbl_vaccinations.create).not.toHaveBeenCalled();
  });

  it("rechaza lote vencido a la fecha de aplicación (en la hora de la clínica)", async () => {
    await expect(service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineOther: "Rabia", lotExpiry: "2026-12-09", ctx })).rejects.toMatchObject({ statusCode: 400, message: "El lote estaba vencido el día de la aplicación." });
  });

  it("editar: solo abierta y solo el responsable; una vacuna que no cambió no se vuelve a validar", async () => {
    prismaMock.tbl_vaccines.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 2, spe_id: DOG }); // se inactivó después
    await expect(service.saveVaccination({ clrId: testId(70), vaccineId: RABIES, laboratory: "Zoetis", lot: "L-2", ctx })).resolves.toEqual({ message: "Vacunación guardada." });
    expect(prismaMock.tbl_vaccinations.update.mock.calls[0][0].data).toMatchObject({ vac_lot: "L-2" });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ use_id_vet: testId(4) }));
    await expect(service.saveVaccination({ clrId: testId(70), vaccineId: RABIES, ctx })).rejects.toMatchObject({ statusCode: 403 });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_state: "CLOSED" }));
    await expect(service.saveVaccination({ clrId: testId(70), vaccineId: RABIES, ctx })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("cerrar la firma el responsable con tarjeta; el auxiliar no puede", async () => {
    await expect(service.closeVaccination({ clrId: testId(70), ctx: { ...ctx, useId: AUX } })).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.closeVaccination({ clrId: testId(70), ctx })).resolves.toEqual({ message: "Vacunación cerrada." });
    expect(prismaMock.tbl_clinical_records.update.mock.calls[0][0].data).toMatchObject({ clr_state: "CLOSED", clr_closed_by: VET });
  });

  it("corregir una cerrada: motivo y algo que cambie, en la misma operación que el historial", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    const same = { vaccineId: RABIES, laboratory: "Zoetis", lot: "L-1" };
    await expect(service.correctVaccination({ clrId: testId(70), correctionReason: "Lote mal digitado", ...same, ctx })).rejects.toMatchObject({ message: "No hay cambios para corregir." });
    await expect(service.correctVaccination({ clrId: testId(70), correctionReason: "Lote mal digitado", ...same, lot: "L-7", ctx })).resolves.toEqual({ message: "Vacunación corregida." });
    const audit = prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data;
    expect(audit.map((row) => row.aud_field)).toEqual(["clr_state", "motivo", "vac_lot"]);
    expect(prismaMock.tbl_clinical_record_history.create.mock.calls.at(-1)[0].data).toMatchObject({ crh_action: "CORRECT", crh_operation_id: "op-1" });
  });

  it("la sugerencia de próxima dosis usa la vacuna de la clínica", async () => {
    prismaMock.tbl_vaccines.findFirst.mockResolvedValueOnce({ vcn_booster_days: 365 });
    await expect(service.previewNextDose({ vaccineId: RABIES, attendedAt: ATTENDED }, ctx)).resolves.toEqual({ boosterDays: 365, nextDoseDate: "2027-12-10" });
    expect(prismaMock.tbl_vaccines.findFirst.mock.calls[0][0].where).toEqual({ vcn_id: RABIES, cli_id: CLINIC });
    prismaMock.tbl_vaccines.findFirst.mockResolvedValueOnce(null);
    await expect(service.previewNextDose({ vaccineId: RABIES }, ctx)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("el carnet lista solo vacunaciones cerradas de la mascota en la clínica", async () => {
    prismaMock.tbl_clinical_records.findMany.mockResolvedValue([
      { clr_id: "a", clr_attended_at: new Date(ATTENDED), vet_user: { use_name: "Ana", use_lastname: "Vet" }, tbl_vaccinations: vaccination({ vac_next_dose_date: new Date("2027-12-10T00:00:00Z"), tbl_vaccines: { vcn_name: "Rabia" } }) },
    ]);
    const card = await service.getPetVaccinations(testId(50), ctx);
    expect(prismaMock.tbl_clinical_records.findMany.mock.calls[0][0].where).toMatchObject({ cli_id: CLINIC, pet_id: testId(50), clr_type: "VACCINATION", clr_state: "CLOSED" });
    expect(card).toEqual([{ clrId: "a", attendedAt: new Date(ATTENDED), vetName: "Ana Vet", vaccineName: "Rabia", laboratory: "Zoetis", lot: "L-1", nextDoseDate: "2027-12-10" }]);
  });

  it("el reintento sin fecha de aplicación es la misma petición: devuelve la vacunación ya creada", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null);
    const input = { petId: testId(50), vaccineOther: "Rabia", ctx, idempotencyKey: KEY };
    const first = await service.saveVaccination(input);
    const created = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce({ clr_id: first.clrId, clr_idempotency_hash: created.clr_idempotency_hash, clr_create_by: VET });
    await expect(service.saveVaccination(input)).resolves.toEqual({ message: "Vacunación registrada.", clrId: first.clrId });
    expect(prismaMock.tbl_clinical_records.create).toHaveBeenCalledTimes(1);
  });

  // ADR-0016, decisión 8: el lote del inventario y su descuento.
  const LOT = testId(90);
  const PRODUCT = testId(80);
  const inventoryLot = (extra = {}) => ({
    plt_id: LOT,
    prd_id: PRODUCT,
    plt_number: "A1",
    plt_expiry_date: new Date("2099-01-01T00:00:00Z"),
    plt_is_default: false,
    tbl_products: { prd_id: PRODUCT, prd_name: "Nobivac", prd_brand: "MSD", prd_type: "VACCINE", vcn_id: RABIES, sta_id: 1 },
    ...extra,
  });

  it("si la vacuna tiene productos en el inventario, el lote es obligatorio; con lote copia número, vencimiento y laboratorio", async () => {
    prismaMock.tbl_products.count.mockResolvedValue(1);
    await expect(service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineId: RABIES, lot: "L-9", ctx })).rejects.toMatchObject({
      statusCode: 400,
      message: "Esta vacuna tiene productos en el inventario: elige el lote.",
    });
    prismaMock.tbl_product_lots.findFirst.mockResolvedValue(inventoryLot());
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([{ plt_id: LOT, _sum: { smv_quantity: "3" } }]);
    await service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineId: RABIES, lotId: LOT, ctx });
    expect(prismaMock.tbl_vaccinations.create.mock.calls[0][0].data).toMatchObject({ plt_id: LOT, vac_lot: "A1", vac_laboratory: "MSD", vac_lot_expiry: new Date("2099-01-01T00:00:00Z") });
    expect(prismaMock.tbl_stock_movements.create).not.toHaveBeenCalled(); // abierta: aún no descuenta
  });

  it("un lote de otro producto o sin existencias se rechaza al registrar", async () => {
    prismaMock.tbl_product_lots.findFirst.mockResolvedValueOnce(inventoryLot({ tbl_products: { ...inventoryLot().tbl_products, vcn_id: testId(61) } }));
    await expect(service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineId: RABIES, lotId: LOT, ctx })).rejects.toMatchObject({ message: "El lote no es de un producto ligado a esta vacuna." });
    prismaMock.tbl_product_lots.findFirst.mockResolvedValueOnce(inventoryLot());
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValueOnce([]);
    await expect(service.saveVaccination({ petId: testId(50), attendedAt: ATTENDED, vaccineId: RABIES, lotId: LOT, ctx })).rejects.toMatchObject({ statusCode: 409, message: "El lote A1 no tiene existencias." });
  });

  it("cerrar con lote bloquea el registro y el producto, y descuenta una unidad en la misma transacción", async () => {
    prismaMock.tbl_vaccinations.findUnique.mockResolvedValue(vaccination({ plt_id: LOT }));
    prismaMock.tbl_product_lots.findFirst.mockResolvedValue(inventoryLot());
    prismaMock.tbl_products.findFirst.mockResolvedValue({ prd_id: PRODUCT, cli_id: CLINIC, prd_name: "Nobivac" });
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([{ plt_id: LOT, _sum: { smv_quantity: "2" } }]);
    await expect(service.closeVaccination({ clrId: testId(70), ctx })).resolves.toEqual({ message: "Vacunación cerrada." });
    expect(prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0])).toEqual([expect.stringMatching(/tbl_clinical_records/), expect.stringMatching(/tbl_products/)]);
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "VACCINATION", smv_quantity: "-1.00", clr_id: testId(70), plt_id: LOT });
  });

  it("cerrar sin lote una vacuna con productos en el inventario se rechaza", async () => {
    prismaMock.tbl_products.count.mockResolvedValue(1);
    await expect(service.closeVaccination({ clrId: testId(70), ctx })).rejects.toMatchObject({ message: "Esta vacuna tiene productos en el inventario: elige el lote antes de cerrar." });
    expect(prismaMock.tbl_clinical_records.update).not.toHaveBeenCalled();
  });

  it("corregir el lote de una cerrada devuelve la dosis del anterior y descuenta del nuevo", async () => {
    const NEW_LOT = testId(91);
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    prismaMock.tbl_vaccinations.findUnique.mockResolvedValue(vaccination({ plt_id: LOT, vac_laboratory: "MSD", vac_lot: "A1" }));
    prismaMock.tbl_product_lots.findFirst.mockResolvedValue(inventoryLot({ plt_id: NEW_LOT, plt_number: "B2" }));
    prismaMock.tbl_products.findFirst.mockResolvedValue({ prd_id: PRODUCT, cli_id: CLINIC, prd_name: "Nobivac" });
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([{ plt_id: NEW_LOT, _sum: { smv_quantity: "5" } }]);
    prismaMock.tbl_stock_movements.findMany.mockResolvedValue([{ prd_id: PRODUCT, plt_id: LOT, smv_quantity: "-1" }]);
    await expect(service.correctVaccination({ clrId: testId(70), correctionReason: "Lote equivocado", vaccineId: RABIES, lotId: NEW_LOT, ctx })).resolves.toEqual({ message: "Vacunación corregida." });
    const created = prismaMock.tbl_stock_movements.create.mock.calls.map((call) => call[0].data);
    expect(created.map((m) => [m.smv_type, m.plt_id, m.smv_quantity])).toEqual([
      ["VACCINATION_VOID", LOT, "1.00"],
      ["VACCINATION", NEW_LOT, "-1.00"],
    ]);
  });
});

