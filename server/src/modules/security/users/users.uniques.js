// Índices UNIQUE de tbl_users (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_users_email_active: "Ya existe un usuario con ese correo." },
  internal: ["uq_users_idempotency_key", "uq_user_signatures_user"],
});
