import { jest } from "@jest/globals";
import { validationResult } from "express-validator";
import { testId } from "../../../helpers/ids.js";
import { createPrismaMock } from "../../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const service = await import("../../../../src/modules/clinical/pets/pets.service.js");
const { ageBetween, estimateBirthDate } = await import("../../../../src/modules/clinical/pets/petsTerms.js");
const { savePetSchema } = await import("../../../../src/modules/clinical/pets/pets.validation.js");

const CLINIC = testId(900);
const DOG = testId(30);
const CAT = testId(31);
const ctx = { useId: testId(1), cliId: CLINIC, ip: "::1", operationId: "op" };
const INPUT = { ownId: testId(10), name: "Luna", speId: DOG, breId: testId(40), sex: "F" };
const pet = (extra = {}) => ({ pet_id: testId(50), cli_id: CLINIC, own_id: testId(10), sta_id: 1, spe_id: DOG, bre_id: testId(40), pet_birth_date: null, pet_birth_date_estimated: 0, pet_deceased_at: null, ...extra });
const lockedTables = () => prismaMock.$queryRawUnsafe.mock.calls.map((c) => c[0].match(/FROM (\w+)/)[1]);

const runSchema = async (body) => {
  const req = { body, headers: { "idempotency-key": "11111111-1111-4111-8111-111111111111" }, get: (n) => req.headers[n.toLowerCase()] };
  for (const rule of savePetSchema) await rule.run(req);
  return validationResult(req).array().map((e) => e.msg);
};

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_clinics.findUnique.mockResolvedValue({ cli_timezone: "UTC" });
  prismaMock.tbl_owners.findUnique.mockResolvedValue({ cli_id: CLINIC, sta_id: 1 });
  prismaMock.tbl_species.findUnique.mockResolvedValue({ sta_id: 1 });
  prismaMock.tbl_breeds.findUnique.mockResolvedValue({ sta_id: 1, spe_id: DOG });
  prismaMock.tbl_pets.findFirst.mockResolvedValue(null);
  prismaMock.tbl_pets.aggregate.mockResolvedValue({ _max: { pet_record_number: 41 } });
});

describe("reglas de mascotas (ADR-0008, decisión 4)", () => {
  it("estima la fecha de nacimiento restando la edad, con el día ajustado al mes", () => {
    expect(estimateBirthDate("2026-12-19", 3, 2)).toBe("2023-10-19");
    expect(estimateBirthDate("2026-03-31", 0, 1)).toBe("2026-02-28");
    expect(estimateBirthDate("2024-03-31", 0, 1)).toBe("2024-02-29");
    expect(estimateBirthDate("2026-01-15", 0, 0)).toBe("2026-01-15");
  });

  it("calcula la edad cumplida en años y meses", () => {
    expect(ageBetween("2023-10-19", "2026-12-19")).toEqual({ years: 3, months: 2 });
    expect(ageBetween("2023-10-20", "2026-12-19")).toEqual({ years: 3, months: 1 });
    expect(ageBetween(null, "2026-12-19")).toBeNull();
  });
});

describe("validación de la mascota (DOM-07)", () => {
  it("especie del catálogo o escrita, una de las dos; raza escrita o del catálogo de esa especie", async () => {
    expect(await runSchema({ ...INPUT })).toEqual([]);
    expect(await runSchema({ ownId: testId(10), name: "Kiwi", speciesOther: "Erizo" })).toEqual([]);
    expect(await runSchema({ ownId: testId(10), name: "X" })).toContain("Elige la especie del catálogo o escríbela, una de las dos.");
    expect(await runSchema({ ...INPUT, speciesOther: "Perro" })).toContain("Elige la especie del catálogo o escríbela, una de las dos.");
    expect(await runSchema({ ...INPUT, breedOther: "Criollo" })).toContain("Elige la raza del catálogo o escríbela, no las dos.");
    expect(await runSchema({ ...INPUT, birthDate: "2020-01-01", approxYears: 2 })).toContain("Da la fecha de nacimiento o la edad aproximada, no las dos.");
    expect(await runSchema({ ...INPUT, microchip: "12345" })).toContain("El microchip lleva 15 dígitos.");
  });
});

describe("pets.service (ADR-0008)", () => {
  it("crea con el siguiente número de historia de la clínica, bloqueando en el orden de LOCK_ORDER", async () => {
    const result = await service.savePet({ ...INPUT, approxYears: 2, approxMonths: 0, ctx, idempotencyKey: null });
    expect(lockedTables()).toEqual(["tbl_clinics", "tbl_owners", "tbl_species", "tbl_breeds"]);
    const data = prismaMock.tbl_pets.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ cli_id: CLINIC, own_id: testId(10), pet_record_number: 42, pet_birth_date_estimated: true, pet_sex: "F", pet_reproductive_status: "UNKNOWN" });
    expect(data.pet_birth_date.toISOString().slice(0, 4)).toBe(String(new Date().getUTCFullYear() - 2));
    expect(result).toMatchObject({ message: "Mascota creada.", recordNumber: 42 });
  });

  it("una raza de otra especie, un propietario de otra clínica o uno inactivo responden 400", async () => {
    prismaMock.tbl_breeds.findUnique.mockResolvedValueOnce({ sta_id: 1, spe_id: CAT });
    await expect(service.savePet({ ...INPUT, ctx })).rejects.toMatchObject({ statusCode: 400, message: "La raza no es de la especie elegida." });
    prismaMock.tbl_owners.findUnique.mockResolvedValueOnce({ cli_id: testId(901), sta_id: 1 });
    await expect(service.savePet({ ...INPUT, ctx })).rejects.toMatchObject({ statusCode: 400, message: "El propietario seleccionado no existe." });
    prismaMock.tbl_owners.findUnique.mockResolvedValueOnce({ cli_id: CLINIC, sta_id: 2 });
    await expect(service.savePet({ ...INPUT, ctx })).rejects.toMatchObject({ statusCode: 400, message: "El propietario seleccionado está inactivo." });
  });

  it("un nacimiento futuro responde 400; un microchip repetido, 409 con la mascota que lo tiene", async () => {
    await expect(service.savePet({ ...INPUT, birthDate: "2999-01-01", ctx })).rejects.toMatchObject({ statusCode: 400 });
    prismaMock.tbl_pets.findFirst.mockResolvedValueOnce({ pet_id: testId(51), pet_name: "Max", pet_record_number: 7 });
    await expect(service.savePet({ ...INPUT, microchip: "123456789012345", ctx })).rejects.toMatchObject({ statusCode: 409, data: { petId: testId(51) } });
  });

  it("editar con la misma fecha conserva que era estimada; cambiar de propietario queda en la bitácora", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValue(pet({ pet_birth_date: new Date("2023-10-19T00:00:00Z"), pet_birth_date_estimated: 1 }));
    const result = await service.savePet({ petId: testId(50), ...INPUT, ownId: testId(11), birthDate: "2023-10-19", ctx });
    expect(result.message).toBe("Mascota actualizada con su nuevo propietario.");
    expect(prismaMock.tbl_pets.update.mock.calls[0][0].data.pet_birth_date_estimated).toBe(1);
    const changes = prismaMock.tbl_audit_log.createMany.mock.calls[0][0].data.map((row) => row.aud_field);
    expect(changes).toContain("own_id");
  });

  it("el fallecimiento no puede ser futuro ni anterior al nacimiento; una mascota de otra clínica, 404", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValue(pet({ pet_birth_date: new Date("2020-05-01T00:00:00Z") }));
    await expect(service.setDeceasedPet({ petId: testId(50), deceasedAt: "2999-01-01", ctx })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.setDeceasedPet({ petId: testId(50), deceasedAt: "2019-01-01", ctx })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.setDeceasedPet({ petId: testId(50), deceasedAt: "2026-01-10", ctx })).resolves.toEqual({ message: "Fallecimiento registrado." });
    prismaMock.tbl_pets.findUnique.mockResolvedValue(pet({ cli_id: testId(901) }));
    await expect(service.setDeceasedPet({ petId: testId(50), deceasedAt: "2026-01-10", ctx })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.deletePet({ petId: testId(50), ctx })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("con registros clínicos (aunque estén anulados) no se elimina: 409", async () => {
    prismaMock.tbl_pets.findUnique.mockResolvedValue(pet());
    prismaMock.tbl_clinical_records.count.mockResolvedValue(3);
    await expect(service.deletePet({ petId: testId(50), ctx })).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining("3 registros clínicos") });
    expect(prismaMock.tbl_clinical_records.count.mock.calls[0][0].where).toEqual({ cli_id: CLINIC, pet_id: testId(50) });
    expect(prismaMock.tbl_pets.update).not.toHaveBeenCalled();
  });

  it("la edad de una mascota fallecida se detiene en la fecha de fallecimiento", async () => {
    prismaMock.tbl_pets.findFirst.mockResolvedValue({
      ...pet({ pet_birth_date: new Date("2015-01-01T00:00:00Z"), pet_deceased_at: new Date("2025-06-01T00:00:00Z") }),
      tbl_owners: { own_name: "Ana", own_mobile: "+573001234567", own_document_type: "CC", own_document_number: "1" },
      tbl_species: { spe_name: "Perro" },
      tbl_breeds: { bre_name: "Beagle" },
    });
    const dto = await service.getPet(testId(50), ctx);
    expect(dto).toMatchObject({ age: { years: 10, months: 5 }, deceasedAt: "2025-06-01", speciesName: "Perro", breedName: "Beagle", ownerDocument: "CC 1" });
  });
});
