// Vacunas de la clínica (ADR-0006): alcance de clínica (cli_id de la sesión). Sin especie = sirve para
// cualquiera; los días de refuerzo solo sugieren la próxima dosis (ADR-0011).
import { defineMaster, createMasterService } from "../../../common/services/master.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";

export const VACCINES_MASTER = defineMaster({
  model: "tbl_vaccines",
  idColumn: "vcn_id",
  idField: "vcnId",
  prefix: "vcn",
  lockEntity: "VACUNA",
  entity: "vaccine",
  plural: "vaccines",
  label: "vacuna",
  labelPlural: "vacunas",
  feminine: true,
  permissions: PERMISSIONS.admin.vaccines,
  clinicScoped: true,
  fields: [
    { field: "name", column: "vcn_name", label: "El nombre", required: true, maxLength: 80, unique: true, filter: true, sortable: true },
    {
      field: "speId",
      column: "spe_id",
      label: "La especie",
      type: "reference",
      filter: true,
      sortable: true,
      // Sin especie = sirve para todas: sale en el selector de cualquier especie.
      emptyMatchesAll: true,
      reference: { model: "tbl_species", idColumn: "spe_id", lockEntity: "ESPECIE", relation: "tbl_species", labelColumn: "spe_name", label: "La especie" },
    },
    { field: "boosterDays", column: "vcn_booster_days", label: "Los días de refuerzo", type: "int", min: 1, max: 1095, sortable: true },
  ],
  selectLabel: "vcn_name",
  selectFilters: ["speId"],
});

export default createMasterService(VACCINES_MASTER);
