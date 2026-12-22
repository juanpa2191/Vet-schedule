// Índices UNIQUE de tbl_clinics (DEC-036). La plataforma crea clínicas con clave de idempotencia (ADR-0015).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  internal: ["uq_clinics_idempotency_key"],
});
