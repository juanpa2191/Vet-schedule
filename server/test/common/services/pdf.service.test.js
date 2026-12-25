import { renderPrescriptionPdf, renderVaccinationCardPdf } from "../../../src/common/services/pdf.service.js";

// PNG de 1×1 píxel: la firma se dibuja como imagen dentro del PDF.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const data = (extra = {}) => ({
  clinic: { name: "Clínica Patitas", taxId: "900123456-7", address: "Calle 1", city: "Medellín", phone: "6041234567", email: null },
  timezone: "America/Bogota",
  number: 7,
  attendedAt: new Date("2026-12-10T15:00:00Z"),
  correctedAt: null,
  owner: { name: "Laura", document: "CC 123", mobile: "+573001112233" },
  pet: { name: "Toby", recordNumber: 12, species: "Canino", breed: null, sex: "M" },
  diagnosis: "Otitis externa",
  notes: "Control en 8 días",
  items: [{ drug: "Amoxicilina", presentation: "250 mg", dose: "1 tableta", route: "Oral", frequency: "cada 12 horas", duration: "7 días", quantity: 14, instructions: "Con comida" }],
  vet: { name: "Ana Vet", professionalCard: "TP-55" },
  signature: { image: PIXEL, mime: "image/png" },
  ...extra,
});

describe("pdf.service (ADR-0012)", () => {
  it("genera un PDF con la firma y sin ella", async () => {
    const signed = await renderPrescriptionPdf(data());
    expect(signed.subarray(0, 5).toString()).toBe("%PDF-");
    const unsigned = await renderPrescriptionPdf(data({ signature: null, correctedAt: new Date("2026-12-11T12:00:00Z") }));
    expect(unsigned.subarray(0, 5).toString()).toBe("%PDF-");
    expect(signed.length).toBeGreaterThan(unsigned.length - 2000);
  });

  it("muchos medicamentos pasan a otra página sin fallar", async () => {
    const items = Array.from({ length: 20 }, (_value, index) => ({ ...data().items[0], drug: `Medicamento ${index + 1}` }));
    const buffer = await renderPrescriptionPdf(data({ items }));
    expect(buffer.toString("latin1").match(/\/Type \/Page\b/g).length).toBeGreaterThan(1);
  });
});

const pageCount = (buffer) => buffer.toString("latin1").match(/\/Type \/Page\b/g).length;

const vaccine = (index, extra = {}) => ({
  attendedAt: new Date(Date.UTC(2026, 11, 10 - index, 15)),
  correctedAt: null,
  vaccine: `Rabia ${index + 1}`,
  laboratory: "Zoetis",
  lot: "L-1",
  nextDoseDate: "2027-12-10",
  vetName: "Ana Vet",
  professionalCard: "TP-55",
  ...extra,
});

const card = (extra = {}) => ({
  clinic: data().clinic,
  timezone: "America/Bogota",
  generatedAt: new Date("2026-12-25T15:00:00Z"),
  generatedBy: "Laura Admin",
  pet: { name: "Toby", recordNumber: 12, species: "Canino", breed: "Criollo", sex: "M", color: "Café", birthDate: "2020-01-01", birthDateEstimated: true, microchip: "123456789012345", deceasedAt: null },
  owner: { name: "Laura", phone: "+573001112233" },
  photo: null,
  vaccinations: [vaccine(0), vaccine(1, { correctedAt: new Date("2026-12-11T12:00:00Z") })],
  dewormings: [{ attendedAt: new Date("2026-12-05T15:00:00Z"), correctedAt: null, type: "BOTH", product: "Milbemax", dose: "1 tableta", nextDate: "2027-03-05", vetName: "Ana Vet", professionalCard: null }],
  ...extra,
});

describe("carnet de vacunas y desparasitación (ADR-0011, decisión 6)", () => {
  it("con vacunas, una corregida, y desparasitaciones: un PDF de una página", async () => {
    const buffer = await renderVaccinationCardPdf(card());
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount(buffer)).toBe(1);
  });

  it("sin registros y con la mascota fallecida también se genera", async () => {
    const buffer = await renderVaccinationCardPdf(card({ vaccinations: [], dewormings: [], pet: { ...card().pet, deceasedAt: "2026-12-20", birthDate: null } }));
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount(buffer)).toBe(1);
  });

  it("muchas vacunas pasan a varias páginas sin fallar", async () => {
    const vaccinations = Array.from({ length: 70 }, (_value, index) => vaccine(index));
    const buffer = await renderVaccinationCardPdf(card({ vaccinations }));
    expect(pageCount(buffer)).toBeGreaterThan(2);
  });

  it("con la foto de la mascota la dibuja junto a sus datos", async () => {
    const withPhoto = await renderVaccinationCardPdf(card({ photo: PIXEL }));
    expect(withPhoto.subarray(0, 5).toString()).toBe("%PDF-");
    expect(withPhoto.toString("latin1")).toMatch(/\/Subtype \/Image/);
  });
});
