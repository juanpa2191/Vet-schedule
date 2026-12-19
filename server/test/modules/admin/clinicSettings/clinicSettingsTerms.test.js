import { isValidNit, isValidPhone, isValidTimezone, nitCheckDigit } from "../../../../src/modules/admin/clinicSettings/clinicSettingsTerms.js";

describe("clinicSettingsTerms (ADR-0005)", () => {
  it("calcula el dígito de verificación del NIT con los pesos de la DIAN", () => {
    expect(nitCheckDigit("900123456")).toBe(8);
    expect(nitCheckDigit("800197268")).toBe(4);
    expect(nitCheckDigit("860002964")).toBe(4);
  });

  it("acepta un NIT con su dígito correcto y rechaza los demás", () => {
    expect(isValidNit("900123456-8")).toBe(true);
    expect(isValidNit(" 800197268-4 ")).toBe(true);
    for (const value of ["900123456-7", "900123456", "90012345A-8", "", null]) expect(isValidNit(value)).toBe(false);
  });

  it("valida la zona horaria contra la lista IANA", () => {
    expect(isValidTimezone("America/Bogota")).toBe(true);
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("America/Medellin")).toBe(false);
  });

  it("exige al menos 7 dígitos en el teléfono", () => {
    expect(isValidPhone("+57 (604) 444-5555")).toBe(true);
    expect(isValidPhone("12345")).toBe(false);
    expect(isValidPhone("tel 1234567")).toBe(false);
  });
});
