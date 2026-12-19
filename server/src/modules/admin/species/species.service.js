// Catálogo global de especies (ADR-0006). Las mascotas lo referencian desde ADR-0008.
import { defineMaster, createMasterService } from "../../../common/services/master.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";

export const SPECIES_MASTER = defineMaster({
  model: "tbl_species",
  idColumn: "spe_id",
  idField: "speId",
  prefix: "spe",
  lockEntity: "ESPECIE",
  entity: "species",
  plural: "species",
  label: "especie",
  labelPlural: "especies",
  feminine: true,
  permissions: PERMISSIONS.admin.species,
  fields: [{ field: "name", column: "spe_name", label: "El nombre", required: true, maxLength: 80, unique: true, filter: true, sortable: true }],
  selectLabel: "spe_name",
  dependents: [
    { model: "tbl_breeds", column: "spe_id", label: "razas" },
    { model: "tbl_vaccines", column: "spe_id", label: "vacunas" },
  ],
});

export default createMasterService(SPECIES_MASTER);
