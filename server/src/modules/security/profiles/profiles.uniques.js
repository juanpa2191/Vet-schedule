// Índices UNIQUE de tbl_profiles (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_profiles_name_active: "Ya existe un perfil con ese nombre." },
  internal: ["uq_profiles_idempotency_key"],
});
