// Índices UNIQUE de tbl_permissions (DEC-036). Interno: el catálogo lo siembran las migraciones.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  internal: ["uq_permissions_key"],
});
