// Índices UNIQUE de tbl_services (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_services_clinic_name_active: "Ya existe un servicio con ese nombre." },
  internal: ["uq_services_idempotency_key", "uq_services_clinic_service"],
});
