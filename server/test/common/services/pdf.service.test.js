import { renderPrescriptionPdf } from "../../../src/common/services/pdf.service.js";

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
