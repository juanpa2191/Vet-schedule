// Catálogo global de razas (ADR-0006). Cada raza es de una especie; el nombre es único dentro de su especie.
import { defineMaster, createMasterService } from "../../../common/services/master.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";

export const BREEDS_MASTER = defineMaster({
  model: "tbl_breeds",
  idColumn: "bre_id",
  idField: "breId",
  prefix: "bre",
  lockEntity: "RAZA",
  entity: "breed",
  plural: "breeds",
  label: "raza",
  labelPlural: "razas",
  feminine: true,
  permissions: PERMISSIONS.admin.breeds,
  fields: [
    { field: "name", column: "bre_name", label: "El nombre", required: true, maxLength: 80, unique: true, filter: true, sortable: true },
    {
      field: "speId",
      column: "spe_id",
      label: "La especie",
      type: "reference",
      required: true,
      filter: true,
      sortable: true,
      reference: { model: "tbl_species", idColumn: "spe_id", lockEntity: "ESPECIE", relation: "tbl_species", labelColumn: "spe_name", label: "La especie" },
    },
  ],
  uniqueScope: ["spe_id"],
  selectLabel: "bre_name",
  selectFilters: ["speId"],
});

export default createMasterService(BREEDS_MASTER);
