// Solo la config de cada catálogo (DEC-020: el comportamiento lo prueba el patrón).
import { createMasterSchemas } from "../../../../src/common/utils/masterValidation.utils.js";
import { SPECIES_MASTER } from "../../../../src/modules/admin/species/species.service.js";
import { BREEDS_MASTER } from "../../../../src/modules/admin/breeds/breeds.service.js";
import { VACCINES_MASTER } from "../../../../src/modules/admin/vaccines/vaccines.service.js";
import { LOCK_ORDER } from "../../../../src/common/services/transaction.service.js";
import { PERMISSIONS } from "../../../../src/common/constants/permissions.constants.js";

describe("catálogos veterinarios (ADR-0006)", () => {
  it("especies y razas son globales; vacunas, de la clínica", () => {
    expect(SPECIES_MASTER.clinicScoped).toBe(false);
    expect(BREEDS_MASTER.clinicScoped).toBe(false);
    expect(VACCINES_MASTER.clinicScoped).toBe(true);
  });

  it("una especie en uso por razas o vacunas no se elimina", () => {
    expect(SPECIES_MASTER.dependents.map((d) => d.model)).toEqual(["tbl_breeds", "tbl_vaccines"]);
  });

  it("el nombre de la raza es único dentro de su especie, y la especie es obligatoria", () => {
    expect(BREEDS_MASTER.uniqueScope).toEqual(["spe_id"]);
    expect(BREEDS_MASTER.fields.find((f) => f.field === "speId").required).toBe(true);
  });

  it("la especie de la vacuna es opcional y los días de refuerzo van de 1 a 1095", () => {
    expect(VACCINES_MASTER.fields.find((f) => f.field === "speId").required).toBeFalsy();
    expect(VACCINES_MASTER.fields.find((f) => f.field === "speId").emptyMatchesAll).toBe(true);
    expect(VACCINES_MASTER.fields.find((f) => f.field === "boosterDays")).toMatchObject({ type: "int", min: 1, max: 1095 });
  });

  it("las entidades de bloqueo están al final de LOCK_ORDER y la especie antes que lo que la referencia (DEC-019)", () => {
    const at = (entity) => LOCK_ORDER.indexOf(entity);
    expect(at("USUARIO")).toBeLessThan(at("ESPECIE"));
    expect(at("ESPECIE")).toBeLessThan(at("RAZA"));
    expect(at("ESPECIE")).toBeLessThan(at("VACUNA"));
  });

  it("cada catálogo usa sus cinco permisos y genera sus seis esquemas", () => {
    for (const [master, perms] of [[SPECIES_MASTER, PERMISSIONS.admin.species], [BREEDS_MASTER, PERMISSIONS.admin.breeds], [VACCINES_MASTER, PERMISSIONS.admin.vaccines]]) {
      expect(master.permissions).toBe(perms);
      expect(Object.keys(perms)).toEqual(["view", "create", "edit", "delete", "changeStatus"]);
      expect(Object.keys(createMasterSchemas(master))).toEqual(["pagination", "get", "select", "save", "changeStatus", "remove"]);
    }
  });
});
