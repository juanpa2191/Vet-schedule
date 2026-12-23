// Índices UNIQUE de tbl_municipalities (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_municipalities_code_active: "Ya existe un municipio con ese código DANE." },
  internal: ["uq_municipalities_idempotency_key"],
});
