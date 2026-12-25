// Servicios cobrables de la clínica (ADR-0017, decisión 2): alcance de clínica (cli_id de la sesión).
// El precio es el final, con IVA incluido (decisión 3); `attention` dice qué atención cobra el servicio,
// para sugerirlo al cobrar una consulta o una vacunación cerrada (decisión 6).
import { defineMaster, createMasterService } from "../../../common/services/master.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { VAT_TREATMENTS } from "../../../common/utils/money.utils.js";

export const SERVICE_ATTENTIONS = Object.freeze(["CONSULTATION", "VACCINATION", "DEWORMING"]);

export const SERVICES_MASTER = defineMaster({
  model: "tbl_services",
  idColumn: "svc_id",
  idField: "svcId",
  prefix: "svc",
  lockEntity: "SERVICIO",
  entity: "service",
  plural: "services",
  label: "servicio",
  labelPlural: "servicios",
  permissions: PERMISSIONS.admin.services,
  clinicScoped: true,
  fields: [
    { field: "name", column: "svc_name", label: "El nombre", required: true, maxLength: 120, unique: true, filter: true, sortable: true },
    { field: "code", column: "svc_code", label: "El código", maxLength: 40, filter: true },
    { field: "price", column: "svc_price", label: "El precio", type: "money", required: true, sortable: true },
    { field: "vat", column: "svc_vat", label: "El IVA", type: "code", options: VAT_TREATMENTS, required: true },
    { field: "attention", column: "svc_attention", label: "La atención que cobra", type: "code", options: SERVICE_ATTENTIONS, filter: true },
  ],
  selectLabel: "svc_name",
  dependents: [{ model: "tbl_sale_lines", column: "svc_id", label: "ventas", countDeleted: true }],
});

export default createMasterService(SERVICES_MASTER);
