// Catálogo global de municipios con su código DANE (ADR-0017, decisión 14). Lo gestiona la plataforma,
// como especies y razas (ADR-0015); las clínicas lo consultan para facturar a nombre propio.
import { defineMaster, createMasterService } from "../../../common/services/master.service.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";

export const MUNICIPALITIES_MASTER = defineMaster({
  model: "tbl_municipalities",
  idColumn: "mun_id",
  idField: "munId",
  prefix: "mun",
  lockEntity: "MUNICIPIO",
  entity: "municipality",
  plural: "municipalities",
  label: "municipio",
  labelPlural: "municipios",
  permissions: PERMISSIONS.admin.municipalities,
  fields: [
    { field: "code", column: "mun_code", label: "El código DANE", required: true, maxLength: 5, unique: true, filter: true, sortable: true },
    { field: "name", column: "mun_name", label: "El nombre", required: true, maxLength: 100, filter: true, sortable: true },
    { field: "department", column: "mun_department", label: "El departamento", required: true, maxLength: 60, filter: true, sortable: true },
  ],
  selectLabel: "mun_name",
  defaultSort: "name",
  // Sin dependientes: propietarios y configuraciones son de cada clínica y la plataforma no los cuenta
  // (alcance de clínica, DEC-045). Un municipio en uso se inactiva; eliminarlo lo deja en los registros
  // que ya lo tienen.
});

export default createMasterService(MUNICIPALITIES_MASTER);
