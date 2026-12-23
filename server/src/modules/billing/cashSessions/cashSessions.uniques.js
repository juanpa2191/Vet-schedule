// Índices UNIQUE de los turnos de caja (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_cash_sessions_open_user: "Ya tienes un turno de caja abierto." },
  internal: [
    "uq_cash_sessions_clinic_session",
    "uq_cash_sessions_idempotency_key",
    "uq_cash_sessions_close_idempotency_key",
    "uq_cash_movements_idempotency_key",
  ],
});
