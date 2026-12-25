import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

// Carnet de vacunas y desparasitación en PDF (ADR-0011, decisión 6): qué lee el service y qué le pasa
// al PDF. El dibujo se prueba en pdf.service.test.js.
const prismaMock = createPrismaMock();
const renderVaccinationCardPdf = jest.fn(async () => Buffer.from("%PDF-1.3 carnet"));
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
jest.unstable_mockModule("../../../../src/common/services/pdf.service.js", () => ({
  renderVaccinationCardPdf,
  renderPrescriptionPdf: jest.fn(),
  renderReceiptPdf: jest.fn(),
  renderCashClosePdf: jest.fn(),
}));
const service = await import("../../../../src/modules/clinical/vaccinations/vaccinations.service.js");
const { getVaccinationCardPdfSchema } = await import("../../../../src/modules/clinical/vaccinations/vaccinations.validation.js");

const CLINIC = testId(900);
const PET = testId(50);
const ctx = { useId: testId(2), cliId: CLINIC, ip: "::1", operationId: "op-1" };
const VET = { use_name: "Ana", use_lastname: "Vet", use_professional_card: "TP-55" };

const pet = (extra = {}) => ({
  pet_name: "Tobías Ñandú",
  pet_record_number: 12,
  pet_species_other: null,
  pet_breed_other: "Criollo",
  pet_sex: "M",
  pet_color: "Café",
  pet_birth_date: new Date("2020-01-01T00:00:00Z"),
  pet_birth_date_estimated: true,
  pet_microchip: "123456789012345",
  pet_deceased_at: null,
  tbl_species: { spe_name: "Canino" },
  tbl_breeds: null,
  tbl_owners: { own_name: "Laura", own_mobile: "+573001112233" },
  ...extra,
});

const vaccinationRecord = (id, attendedAt, extra = {}) => ({
  clr_id: testId(id),
  clr_type: "VACCINATION",
  clr_attended_at: new Date(attendedAt),
  vet_user: VET,
  tbl_vaccinations: { vac_vaccine_other: null, vac_laboratory: "Zoetis", vac_lot: "L-1", vac_next_dose_date: new Date("2027-12-10T00:00:00Z"), tbl_vaccines: { vcn_name: "Rabia" } },
  tbl_dewormings: null,
  tbl_clinical_record_history: [],
  ...extra,
});

const dewormingRecord = (id, attendedAt, deworming = {}) => ({
  clr_id: testId(id),
  clr_type: "DEWORMING",
  clr_attended_at: new Date(attendedAt),
  vet_user: VET,
  tbl_vaccinations: null,
  tbl_dewormings: {
    dwm_type: "INTERNAL",
    dwm_dose: null,
    dwm_quantity: "1.50",
    dwm_product_other: null,
    dwm_next_date: new Date("2027-03-05T00:00:00Z"),
    tbl_product_lots: { tbl_products: { prd_name: "Milbemax", prd_unit: "TABLET" } },
    ...deworming,
  },
  tbl_clinical_record_history: [],
});

const runSchema = async (schema, query) => {
  const req = { query, headers: {}, get: () => undefined };
  for (const rule of schema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_pets.findFirst.mockResolvedValue(pet());
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({
    cli_name: "Clínica Patitas",
    cli_tax_id: "900123456-7",
    cli_address: "Calle 1",
    cli_city: "Medellín",
    cli_phone: "6041234567",
    cli_email: null,
    cli_timezone: "America/Bogota",
  });
  prismaMock.tbl_users.findUnique.mockResolvedValue({ use_name: "Laura", use_lastname: "Admin" });
  prismaMock.tbl_clinical_records.findMany.mockResolvedValue([]);
});

describe("carnet de vacunas en PDF (ADR-0011, decisión 6)", () => {
  it("lee solo vacunas y desparasitaciones cerradas de la mascota en la clínica, de la más reciente a la más antigua", async () => {
    await service.getVaccinationCardPdf(PET, ctx);
    expect(prismaMock.tbl_pets.findFirst.mock.calls[0][0].where).toEqual({ pet_id: PET, cli_id: CLINIC, sta_id: { not: 3 } });
    const query = prismaMock.tbl_clinical_records.findMany.mock.calls[0][0];
    // Ni abiertas (no están firmadas) ni anuladas.
    expect(query.where).toEqual({ cli_id: CLINIC, pet_id: PET, clr_type: { in: ["VACCINATION", "DEWORMING"] }, clr_state: "CLOSED" });
    expect(query.orderBy).toEqual([{ clr_attended_at: "desc" }, { clr_id: "desc" }]);
  });

  it("arma el carnet: mascota, propietario solo con nombre y teléfono, vacunas con la corregida y desparasitaciones", async () => {
    prismaMock.tbl_clinical_records.findMany.mockResolvedValue([
      vaccinationRecord(71, "2026-12-10T15:00:00Z", { tbl_clinical_record_history: [{ crh_create_at: new Date("2026-12-11T12:00:00Z") }] }),
      dewormingRecord(72, "2026-12-05T15:00:00Z"),
      vaccinationRecord(73, "2025-12-10T15:00:00Z", {
        tbl_vaccinations: { vac_vaccine_other: "Polivalente importada", vac_laboratory: null, vac_lot: null, vac_next_dose_date: null, tbl_vaccines: null },
      }),
      dewormingRecord(74, "2025-11-05T15:00:00Z", { dwm_type: "EXTERNAL", dwm_dose: "1 pipeta", dwm_quantity: null, dwm_product_other: "Frontline", dwm_next_date: null, tbl_product_lots: null }),
    ]);
    const { buffer, fileName } = await service.getVaccinationCardPdf(PET, ctx);
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(fileName).toBe("carnet-12-tobias-nandu.pdf");

    const data = renderVaccinationCardPdf.mock.calls[0][0];
    expect(data.clinic).toEqual({ name: "Clínica Patitas", taxId: "900123456-7", address: "Calle 1", city: "Medellín", phone: "6041234567", email: null });
    expect(data.timezone).toBe("America/Bogota");
    expect(data.generatedBy).toBe("Laura Admin");
    expect(data.pet).toEqual({
      name: "Tobías Ñandú",
      recordNumber: 12,
      species: "Canino",
      breed: "Criollo",
      sex: "M",
      color: "Café",
      birthDate: "2020-01-01",
      birthDateEstimated: true,
      microchip: "123456789012345",
      deceasedAt: null,
    });
    expect(data.owner).toEqual({ name: "Laura", phone: "+573001112233" });
    expect(data.photo).toBeNull();
    expect(data.vaccinations).toEqual([
      {
        attendedAt: new Date("2026-12-10T15:00:00Z"),
        correctedAt: new Date("2026-12-11T12:00:00Z"),
        vetName: "Ana Vet",
        professionalCard: "TP-55",
        vaccine: "Rabia",
        laboratory: "Zoetis",
        lot: "L-1",
        nextDoseDate: "2027-12-10",
      },
      expect.objectContaining({ vaccine: "Polivalente importada", correctedAt: null, nextDoseDate: null }),
    ]);
    expect(data.dewormings).toEqual([
      expect.objectContaining({ type: "INTERNAL", product: "Milbemax", dose: "1.5 tabletas", nextDate: "2027-03-05", vetName: "Ana Vet" }),
      expect.objectContaining({ type: "EXTERNAL", product: "Frontline", dose: "1 pipeta", nextDate: null }),
    ]);
  });

  it("una mascota fallecida lleva la fecha; sin registros el carnet sale igual", async () => {
    prismaMock.tbl_pets.findFirst.mockResolvedValue(pet({ pet_deceased_at: new Date("2026-12-20T00:00:00Z") }));
    await service.getVaccinationCardPdf(PET, ctx);
    const data = renderVaccinationCardPdf.mock.calls[0][0];
    expect(data.pet.deceasedAt).toBe("2026-12-20");
    expect(data.vaccinations).toEqual([]);
    expect(data.dewormings).toEqual([]);
  });

  it("una mascota de otra clínica (o eliminada) responde 404 y no genera nada", async () => {
    prismaMock.tbl_pets.findFirst.mockResolvedValue(null);
    await expect(service.getVaccinationCardPdf(PET, ctx)).rejects.toMatchObject({ statusCode: 404, message: "No se encontró la mascota." });
    expect(prismaMock.tbl_clinical_records.findMany).not.toHaveBeenCalled();
    expect(renderVaccinationCardPdf).not.toHaveBeenCalled();
  });

  it("el nombre del archivo queda limpio", () => {
    expect(service.vaccinationCardFileName(7, "Lú/na \"la\" grande")).toBe("carnet-7-lu-na-la-grande.pdf");
    expect(service.vaccinationCardFileName(8, "***")).toBe("carnet-8-mascota.pdf");
    expect(service.vaccinationCardFileName(9, "a".repeat(39) + " bc")).toBe(`carnet-9-${"a".repeat(39)}.pdf`);
  });

  it("validación: la mascota es obligatoria y debe ser un id", async () => {
    expect(await runSchema(getVaccinationCardPdfSchema, {})).not.toEqual([]);
    expect(await runSchema(getVaccinationCardPdfSchema, { petId: "123" })).not.toEqual([]);
    expect(await runSchema(getVaccinationCardPdfSchema, { petId: PET })).toEqual([]);
  });
});
