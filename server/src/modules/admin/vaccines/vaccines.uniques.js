// Índices UNIQUE de tbl_vaccines (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_vaccines_clinic_name_active: "Ya existe una vacuna con ese nombre." },
  internal: ["uq_vaccines_idempotency_key", "uq_vaccines_clinic_vaccine"],
});
