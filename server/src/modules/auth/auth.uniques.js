// Índices UNIQUE de las tablas de sesión (DEC-036). Todos internos: el usuario nunca escribe estos valores.
import { defineUniques } from "../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  internal: ["uq_sessions_key", "uq_sessions_refresh_hash", "uq_login_attempts_user"],
});
