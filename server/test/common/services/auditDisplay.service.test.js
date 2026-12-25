import { jest } from "@jest/globals";
import { testId } from "../../helpers/ids.js";
import { createPrismaMock } from "../../helpers/prisma.mock.js";

const prismaMock = createPrismaMock();
jest.unstable_mockModule("../../../src/common/configs/prismaClient.js", () => ({ prisma: prismaMock }));
const { describeChanges, UNAVAILABLE_TEXT } = await import("../../../src/common/services/auditDisplay.service.js");

const CLINIC = testId(900);
const ctx = { useId: testId(2), cliId: CLINIC };
const PET = testId(50);
const VET = testId(2);
const OTHER_VET = testId(3);

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.tbl_pets.findMany.mockResolvedValue([{ pet_id: PET, pet_name: "Luna", pet_record_number: 42 }]);
  prismaMock.tbl_users.findMany.mockResolvedValue([{ use_id: VET, use_name: "Ana", use_lastname: "Gómez" }]);
  prismaMock.tbl_vaccines.findMany.mockResolvedValue([{ vcn_id: testId(60), vcn_name: "Rabia" }]);
  prismaMock.tbl_product_lots.findMany.mockResolvedValue([
    { plt_id: testId(70), plt_number: "L-2231", plt_expiry_date: new Date("2027-05-31T00:00:00Z"), tbl_products: { prd_name: "Nobivac Rabies" } },
  ]);
  prismaMock.tbl_clinical_records.findMany.mockResolvedValue([{ clr_id: testId(80), clr_attended_at: new Date("2026-12-20T15:00:00Z") }]);
});

describe("describeChanges (historial legible)", () => {
  it("pone el nombre de la mascota y del veterinario en vez del id", async () => {
    const [pet, vet] = await describeChanges(
      [
        { field: "pet_id", oldValue: null, newValue: PET },
        { field: "use_id_vet", oldValue: OTHER_VET, newValue: VET },
      ],
      ctx
    );
    expect(pet).toMatchObject({ kind: "reference", oldText: null, newText: "Luna (HC 42)", newValue: PET });
    // El otro veterinario no vino en la consulta (otra clínica o borrado): nunca se muestra su id.
    expect(vet).toMatchObject({ oldText: UNAVAILABLE_TEXT, newText: "Ana Gómez" });
  });

  it("busca cada tipo una sola vez, dentro de la clínica de la sesión", async () => {
    await describeChanges(
      [
        { field: "use_id_vet", oldValue: VET, newValue: OTHER_VET },
        { field: "use_id_vet", oldValue: OTHER_VET, newValue: VET },
      ],
      ctx
    );
    expect(prismaMock.tbl_users.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.tbl_users.findMany.mock.calls[0][0].where).toEqual({ cli_id: CLINIC, use_id: { in: [VET, OTHER_VET] } });
    expect(prismaMock.tbl_pets.findMany).not.toHaveBeenCalled();
  });

  it("vacuna, lote del inventario y consulta de origen con su texto", async () => {
    const result = await describeChanges(
      [
        { field: "vcn_id", oldValue: null, newValue: testId(60) },
        { field: "plt_id", oldValue: null, newValue: testId(70) },
        { field: "clr_id_consultation", oldValue: null, newValue: testId(80) },
      ],
      ctx
    );
    expect(result.map((change) => change.newText)).toEqual(["Rabia", "Nobivac Rabies (lote L-2231, vence 31/05/2027)", "Consulta del 20/12/2026"]);
    expect(prismaMock.tbl_product_lots.findMany.mock.calls[0][0].where).toEqual({ plt_id: { in: [testId(70)] }, tbl_products: { cli_id: CLINIC } });
  });

  it("marca las fechas con su tipo y deja el valor para que el cliente lo formatee", async () => {
    const [attended, nextDose] = await describeChanges(
      [
        { field: "clr_attended_at", oldValue: null, newValue: "2026-12-22T21:06:39.075Z" },
        { field: "vac_next_dose_date", oldValue: "2027-01-10", newValue: "2027-02-10" },
      ],
      ctx
    );
    expect(attended).toMatchObject({ kind: "datetime", oldText: null, newText: null, newValue: "2026-12-22T21:06:39.075Z" });
    expect(nextDose).toMatchObject({ kind: "date", oldValue: "2027-01-10" });
  });

  it("un campo desconocido o de texto sigue igual, sin consultas", async () => {
    const [change] = await describeChanges([{ field: "con_weight_kg", oldValue: "40.000", newValue: "4.000" }], ctx);
    expect(change).toEqual({ field: "con_weight_kg", oldValue: "40.000", newValue: "4.000", kind: "text", oldText: null, newText: null });
    expect(prismaMock.tbl_users.findMany).not.toHaveBeenCalled();
  });

  it("una referencia vacía no se busca ni se marca como no disponible", async () => {
    const [change] = await describeChanges([{ field: "plt_id", oldValue: "", newValue: null }], ctx);
    expect(change).toMatchObject({ oldText: null, newText: null });
    expect(prismaMock.tbl_product_lots.findMany).not.toHaveBeenCalled();
  });
});
