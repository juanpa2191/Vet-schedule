import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/dewormings/dewormings.service.js");
const terms = await import("../../../../src/modules/clinical/dewormings/dewormingsTerms.js");
const { saveDewormingSchema, previewNextDateSchema } = await import("../../../../src/modules/clinical/dewormings/dewormings.validation.js");
const { voidClinicalRecord } = await import("../../../../src/modules/clinical/clinicalRecords/clinicalRecords.service.js");

const CLINIC = testId(900);
const VET = testId(2);
const AUX = testId(3);
const PET = testId(50);
const CLR = testId(70);
const LOT = testId(90);
const PRODUCT = testId(80);
const ctx = { useId: VET, cliId: CLINIC, ip: "::1", operationId: "op-1" };
const KEY = "11111111-1111-4111-8111-111111111111";
const ATTENDED = "2026-12-10T15:00:00.000Z";
const record = (extra = {}) => ({ clr_id: CLR, cli_id: CLINIC, pet_id: PET, clr_type: "DEWORMING", clr_state: "OPEN", use_id_vet: VET, clr_attended_at: new Date(ATTENDED), ...extra });
const deworming = (extra = {}) => ({
  clr_id: CLR,
  dwm_type: "INTERNAL",
  plt_id: null,
  dwm_quantity: null,
  dwm_product_other: "Drontal",
  dwm_dose: null,
  dwm_route: "ORAL",
  dwm_weight_kg: null,
  dwm_next_date: null,
  dwm_observations: null,
  ...extra,
});
const inventoryLot = (extra = {}) => ({
  plt_id: LOT,
  prd_id: PRODUCT,
  plt_number: "A1",
  plt_expiry_date: new Date("2099-01-01T00:00:00Z"),
  plt_is_default: false,
  tbl_products: { prd_id: PRODUCT, prd_name: "Milbemax", prd_type: "MEDICATION", prd_unit: "TABLET", sta_id: 1 },
  ...extra,
});

const runSchema = async (schema, body, headers = { "idempotency-key": KEY }, location = "body") => {
  const req = { body: location === "body" ? body : {}, query: location === "query" ? body : {}, headers, get: (n) => headers[n.toLowerCase()] };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota", cli_deworm_internal_days: 90, cli_deworm_external_days: 30 });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, use_professional_card: "TP-55" });
  prismaMock.tbl_pets.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1, pet_birth_date: null, pet_deceased_at: null });
  prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record());
  prismaMock.tbl_dewormings.findUnique.mockResolvedValue(deworming());
  prismaMock.tbl_product_lots.findFirst.mockResolvedValue(inventoryLot());
  prismaMock.tbl_products.findFirst.mockResolvedValue({ prd_id: PRODUCT, cli_id: CLINIC, prd_name: "Milbemax", prd_unit: "TABLET" });
  prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([{ plt_id: LOT, _sum: { smv_quantity: "3" } }]);
});

describe("reglas de la desparasitación (ADR-0021)", () => {
  it("próxima fecha: interna +90, externa +30, las dos el menor; con los días de la clínica", () => {
    const days = { internal: 90, external: 30 };
    expect(terms.suggestedNextDate("2026-12-10", "INTERNAL", days)).toBe("2027-03-10");
    expect(terms.suggestedNextDate("2026-12-10", "EXTERNAL", days)).toBe("2027-01-09");
    expect(terms.suggestedNextDate("2026-12-10", "BOTH", days)).toBe("2027-01-09");
    expect(terms.suggestedNextDate("2026-12-10", "BOTH", { internal: 20, external: 60 })).toBe("2026-12-30");
    expect(terms.suggestedNextDate("2026-12-10", "OTRO", days)).toBeNull();
  });

  it("la próxima fecha es posterior a la atención y antes de dos años", () => {
    expect(terms.nextDateProblem("2026-12-10", "2026-12-10")).toBe("La próxima desparasitación debe ser posterior a la atención.");
    expect(terms.nextDateProblem("2028-12-10", "2026-12-10")).toBe("La próxima desparasitación debe ser antes de dos años.");
    expect(terms.nextDateProblem("2028-12-09", "2026-12-10")).toBeNull();
    expect(terms.nextDateProblem(null, "2026-12-10")).toBeNull();
  });

  it("producto del inventario con cantidad, o escrito sin cantidad (DOM-32)", () => {
    expect(terms.productProblem({ plt_id: LOT, dwm_quantity: "1.00", dwm_product_other: null })).toBeNull();
    expect(terms.productProblem({ plt_id: null, dwm_quantity: null, dwm_product_other: "Drontal" })).toBeNull();
    expect(terms.productProblem({ plt_id: LOT, dwm_quantity: null, dwm_product_other: null })).toBe("Escribe la cantidad usada del producto.");
    expect(terms.productProblem({ plt_id: LOT, dwm_quantity: "1.00", dwm_product_other: "Drontal" })).toBe("Elige el producto del inventario o escribe su nombre: uno de los dos.");
    expect(terms.productProblem({ plt_id: null, dwm_quantity: null, dwm_product_other: null })).toBe("Elige el producto del inventario o escribe su nombre: uno de los dos.");
  });

  it("cantidad de 0,01 a 999 con 2 decimales y peso de 0,01 a 150", () => {
    expect(terms.isDewormingQuantity("0,5")).toBe(true);
    expect(terms.isDewormingQuantity("999")).toBe(true);
    expect(terms.isDewormingQuantity("999.01")).toBe(false);
    expect(terms.isDewormingQuantity("0.001")).toBe(false);
    expect(terms.isDewormingQuantity("0")).toBe(false);
    expect(terms.isWeight("4,5")).toBe(true);
    expect(terms.isWeight("150.001")).toBe(false);
    expect(terms.isWeight("0")).toBe(false);
    expect(terms.weightText("4,5")).toBe("4.500");
    expect(terms.quantityText("0,5")).toBe("0.50");
  });

  it("la de ambos tipos cubre la interna y la externa", () => {
    expect(terms.coversType("BOTH", "INTERNAL")).toBe(true);
    expect(terms.coversType("EXTERNAL", "INTERNAL")).toBe(false);
  });

  it("validación: tipo de la lista, producto uno de los dos, cantidad con el lote, topes", async () => {
    expect(await runSchema(saveDewormingSchema, { petId: PET, type: "INTERNAL", productOther: "Drontal" })).toEqual([]);
    expect(await runSchema(saveDewormingSchema, { petId: PET, type: "INTERNAL", lotId: LOT, quantity: "0,5" })).toEqual([]);
    const bad = await runSchema(saveDewormingSchema, { petId: PET, type: "X", lotId: LOT, productOther: "D", dose: "x".repeat(121), route: "NASAL", weightKg: "151", quantity: "1000" });
    expect(bad).toEqual(
      expect.arrayContaining([
        "Elige el tipo: interna, externa o las dos.",
        "El nombre del producto debe tener entre 2 y 150 caracteres.",
        "La dosis admite hasta 120 caracteres.",
        "La vía no es válida.",
        "El peso va de 0,01 a 150 kg.",
        "La cantidad usada va de 0,01 a 999, con hasta 2 decimales.",
        "Elige el producto del inventario o escribe su nombre: uno de los dos.",
      ])
    );
    expect(await runSchema(saveDewormingSchema, { petId: PET, type: "INTERNAL", lotId: LOT })).toContain("Escribe la cantidad usada del producto.");
    expect(await runSchema(previewNextDateSchema, { type: "BOTH" }, {}, "query")).toEqual([]);
  });
});

describe("dewormings.service (ADR-0021)", () => {
  it("el auxiliar registra nombrando al veterinario; bloquea la mascota; guarda la cantidad como texto exacto", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null); // la clave no se usó antes
    const result = await service.saveDeworming({
      petId: PET,
      vetId: VET,
      attendedAt: ATTENDED,
      type: "BOTH",
      lotId: LOT,
      quantity: "0,5",
      weightKg: "4,2",
      nextDate: "2027-01-09",
      ctx: { ...ctx, useId: AUX },
      idempotencyKey: KEY,
    });
    expect(prismaMock.$queryRawUnsafe.mock.calls[0][0]).toMatch(/FROM tbl_pets/);
    const base = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    expect(base).toMatchObject({ clr_type: "DEWORMING", use_id_vet: VET, clr_create_by: AUX, clr_state: "OPEN" });
    expect(prismaMock.tbl_dewormings.create.mock.calls[0][0].data).toMatchObject({
      clr_id: base.clr_id,
      clr_type: "DEWORMING",
      dwm_type: "BOTH",
      plt_id: LOT,
      dwm_quantity: "0.50",
      dwm_weight_kg: "4.200",
      dwm_next_date: new Date("2027-01-09T00:00:00Z"),
    });
    expect(prismaMock.tbl_stock_movements.create).not.toHaveBeenCalled(); // abierta: aún no descuenta
    expect(result).toEqual({ message: "Desparasitación registrada.", clrId: base.clr_id });
  });

  it("rechaza un lote que no es de un medicamento, vencido o sin existencias", async () => {
    const input = { petId: PET, attendedAt: ATTENDED, type: "INTERNAL", lotId: LOT, quantity: "1", ctx };
    prismaMock.tbl_product_lots.findFirst.mockResolvedValueOnce(inventoryLot({ tbl_products: { ...inventoryLot().tbl_products, prd_type: "VACCINE" } }));
    await expect(service.saveDeworming(input)).rejects.toMatchObject({ statusCode: 400, message: "El lote no es de un medicamento del inventario." });
    prismaMock.tbl_product_lots.findFirst.mockResolvedValueOnce(inventoryLot({ plt_expiry_date: new Date("2026-12-09T00:00:00Z") }));
    await expect(service.saveDeworming(input)).rejects.toMatchObject({ message: "El lote estaba vencido el día de la desparasitación." });
    prismaMock.tbl_product_lots.findFirst.mockResolvedValueOnce(null); // de otra clínica
    await expect(service.saveDeworming(input)).rejects.toMatchObject({ statusCode: 400 });
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValueOnce([]);
    await expect(service.saveDeworming(input)).rejects.toMatchObject({ statusCode: 409, message: "El lote A1 no tiene existencias." });
    expect(prismaMock.tbl_dewormings.create).not.toHaveBeenCalled();
  });

  it("rechaza una próxima fecha no posterior a la atención", async () => {
    await expect(service.saveDeworming({ petId: PET, attendedAt: ATTENDED, type: "INTERNAL", productOther: "Drontal", nextDate: "2026-12-10", ctx })).rejects.toMatchObject({
      statusCode: 400,
      message: "La próxima desparasitación debe ser posterior a la atención.",
    });
  });

  it("editar: solo abierta y solo el responsable", async () => {
    await expect(service.saveDeworming({ clrId: CLR, type: "INTERNAL", productOther: "Drontal Plus", route: "ORAL", ctx })).resolves.toEqual({ message: "Desparasitación guardada." });
    expect(prismaMock.tbl_dewormings.update.mock.calls[0][0].data).toMatchObject({ dwm_product_other: "Drontal Plus" });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ use_id_vet: testId(4) }));
    await expect(service.saveDeworming({ clrId: CLR, type: "INTERNAL", productOther: "Drontal", ctx })).rejects.toMatchObject({ statusCode: 403 });
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(record({ clr_state: "CLOSED" }));
    await expect(service.saveDeworming({ clrId: CLR, type: "INTERNAL", productOther: "Drontal", ctx })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("los decimales guardados no cuentan como cambio", async () => {
    prismaMock.tbl_dewormings.findUnique.mockResolvedValue(deworming({ plt_id: LOT, dwm_product_other: null, dwm_quantity: "1", dwm_weight_kg: "4.2" }));
    await expect(service.saveDeworming({ clrId: CLR, type: "INTERNAL", lotId: LOT, quantity: "1.00", weightKg: "4,200", route: "ORAL", ctx })).resolves.toEqual({ message: "No había cambios." });
  });

  it("cerrar con lote bloquea registro y producto y descuenta la cantidad usada", async () => {
    prismaMock.tbl_dewormings.findUnique.mockResolvedValue(deworming({ plt_id: LOT, dwm_product_other: null, dwm_quantity: "0.5" }));
    await expect(service.closeDeworming({ clrId: CLR, ctx })).resolves.toEqual({ message: "Desparasitación cerrada." });
    expect(prismaMock.$queryRawUnsafe.mock.calls.map((call) => call[0])).toEqual([expect.stringMatching(/tbl_clinical_records/), expect.stringMatching(/tbl_products/)]);
    expect(prismaMock.tbl_clinical_records.update.mock.calls[0][0].data).toMatchObject({ clr_state: "CLOSED", clr_closed_by: VET });
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "DEWORMING", smv_quantity: "-0.50", clr_id: CLR, plt_id: LOT });
  });

  it("cerrar sin existencias suficientes: 409 con lo que hay y lo registrado", async () => {
    prismaMock.tbl_dewormings.findUnique.mockResolvedValue(deworming({ plt_id: LOT, dwm_product_other: null, dwm_quantity: "1" }));
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([{ plt_id: LOT, _sum: { smv_quantity: "0.5" } }]);
    await expect(service.closeDeworming({ clrId: CLR, ctx })).rejects.toMatchObject({ statusCode: 409, message: "El lote A1 tiene 0,5 tabletas; registraste 1." });
    expect(prismaMock.tbl_stock_movements.create).not.toHaveBeenCalled();
  });

  it("cerrar: el auxiliar no puede firmar", async () => {
    await expect(service.closeDeworming({ clrId: CLR, ctx: { ...ctx, useId: AUX } })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("un registro de otro tipo responde 404", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_type: "VACCINATION" }));
    await expect(service.closeDeworming({ clrId: CLR, ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("corregir la cantidad devuelve lo descontado y descuenta lo nuevo", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    prismaMock.tbl_dewormings.findUnique.mockResolvedValue(deworming({ plt_id: LOT, dwm_product_other: null, dwm_quantity: "1" }));
    prismaMock.tbl_stock_movements.findMany.mockResolvedValue([{ prd_id: PRODUCT, plt_id: LOT, smv_quantity: "-1" }]);
    await expect(service.correctDeworming({ clrId: CLR, correctionReason: "Era media tableta", type: "INTERNAL", lotId: LOT, quantity: "0.5", route: "ORAL", ctx })).resolves.toEqual({
      message: "Desparasitación corregida.",
    });
    const created = prismaMock.tbl_stock_movements.create.mock.calls.map((call) => call[0].data);
    expect(created.map((m) => [m.smv_type, m.smv_quantity])).toEqual([
      ["DEWORMING_VOID", "1.00"],
      ["DEWORMING", "-0.50"],
    ]);
    const audit = prismaMock.tbl_audit_log.createMany.mock.calls.at(-1)[0].data;
    expect(audit.map((row) => row.aud_field)).toEqual(["clr_state", "motivo", "dwm_quantity"]);
  });

  it("corregir sin cambios se rechaza", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    await expect(service.correctDeworming({ clrId: CLR, correctionReason: "Sin cambios reales", type: "INTERNAL", productOther: "Drontal", route: "ORAL", ctx })).rejects.toMatchObject({
      message: "No hay cambios para corregir.",
    });
  });

  it("anular una cerrada devuelve con DEWORMING_VOID", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValue(record({ clr_state: "CLOSED" }));
    prismaMock.tbl_stock_movements.findMany.mockResolvedValue([{ prd_id: PRODUCT, plt_id: LOT, smv_quantity: "-0.5" }]);
    await expect(voidClinicalRecord({ clrId: CLR, reason: "Registrada en la mascota equivocada", ctx })).resolves.toEqual({ message: "Registro anulado." });
    expect(prismaMock.tbl_stock_movements.findMany.mock.calls[0][0].where.smv_type).toEqual({ in: ["DEWORMING", "DEWORMING_VOID"] });
    expect(prismaMock.tbl_stock_movements.create.mock.calls[0][0].data).toMatchObject({ smv_type: "DEWORMING_VOID", smv_quantity: "0.50", smv_reason: "Registrada en la mascota equivocada" });
  });

  it("la sugerencia usa los días de la clínica", async () => {
    await expect(service.previewNextDate({ type: "INTERNAL", attendedAt: ATTENDED }, ctx)).resolves.toEqual({ days: { internal: 90, external: 30 }, nextDate: "2027-03-10" });
    prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "America/Bogota", cli_deworm_internal_days: 60, cli_deworm_external_days: 21 });
    await expect(service.previewNextDate({ type: "EXTERNAL", attendedAt: ATTENDED }, ctx)).resolves.toMatchObject({ nextDate: "2026-12-31" });
  });

  it("lotes: medicamentos activos de la clínica con existencias y sin vencer, el que vence primero arriba", async () => {
    prismaMock.tbl_products.findMany.mockResolvedValue([{ prd_id: PRODUCT, prd_name: "Milbemax", prd_presentation: "Perro 5-25 kg", prd_unit: "TABLET" }]);
    const OLD = testId(91);
    const EMPTY = testId(92);
    prismaMock.tbl_product_lots.findMany.mockResolvedValue([
      { plt_id: LOT, prd_id: PRODUCT, plt_number: "A1", plt_expiry_date: new Date("2099-01-01T00:00:00Z"), plt_is_default: false },
      { plt_id: OLD, prd_id: PRODUCT, plt_number: "A0", plt_expiry_date: new Date("2027-06-01T00:00:00Z"), plt_is_default: false },
      { plt_id: EMPTY, prd_id: PRODUCT, plt_number: "A2", plt_expiry_date: null, plt_is_default: false },
    ]);
    prismaMock.tbl_stock_movements.groupBy.mockResolvedValue([
      { plt_id: LOT, _sum: { smv_quantity: "3" } },
      { plt_id: OLD, _sum: { smv_quantity: "1.5" } },
    ]);
    const lots = await service.getDewormingLots({ attendedAt: ATTENDED }, ctx);
    expect(prismaMock.tbl_products.findMany.mock.calls[0][0].where).toEqual({ cli_id: CLINIC, prd_type: "MEDICATION", sta_id: 1 });
    expect(lots.map((lot) => lot.value)).toEqual([OLD, LOT]);
    expect(lots[0]).toMatchObject({ stock: "1.50", unit: "TABLET", label: "Milbemax · Perro 5-25 kg · lote A0 · vence 2027-06-01 · 1.50 tabletas" });
  });

  it("la ficha lista solo desparasitaciones cerradas de la mascota en la clínica", async () => {
    prismaMock.tbl_clinical_records.findMany.mockResolvedValue([
      {
        clr_id: "a",
        clr_attended_at: new Date(ATTENDED),
        vet_user: { use_name: "Ana", use_lastname: "Vet" },
        tbl_dewormings: { ...deworming({ plt_id: LOT, dwm_product_other: null, dwm_quantity: "1", dwm_next_date: new Date("2027-03-10T00:00:00Z") }), tbl_product_lots: { plt_number: "A1", plt_expiry_date: null, plt_is_default: false, tbl_products: { prd_name: "Milbemax", prd_unit: "TABLET" } } },
      },
    ]);
    const rows = await service.getPetDewormings(PET, ctx);
    expect(prismaMock.tbl_clinical_records.findMany.mock.calls[0][0].where).toMatchObject({ cli_id: CLINIC, pet_id: PET, clr_type: "DEWORMING", clr_state: "CLOSED" });
    expect(rows).toEqual([{ clrId: "a", attendedAt: new Date(ATTENDED), vetName: "Ana Vet", type: "INTERNAL", productName: "Milbemax", dose: null, lot: "A1", nextDate: "2027-03-10" }]);
  });

  it("el reintento con la misma clave devuelve la desparasitación ya creada", async () => {
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce(null);
    const input = { petId: PET, type: "EXTERNAL", productOther: "Bravecto", ctx, idempotencyKey: KEY };
    const first = await service.saveDeworming(input);
    const created = prismaMock.tbl_clinical_records.create.mock.calls[0][0].data;
    prismaMock.tbl_clinical_records.findUnique.mockResolvedValueOnce({ clr_id: first.clrId, clr_idempotency_hash: created.clr_idempotency_hash, clr_create_by: VET });
    await expect(service.saveDeworming(input)).resolves.toEqual({ message: "Desparasitación registrada.", clrId: first.clrId });
    expect(prismaMock.tbl_clinical_records.create).toHaveBeenCalledTimes(1);
  });
});
