// Índices UNIQUE de la agenda (DEC-036). Los mantiene el servidor: las claves de idempotencia de la cita
// y de su historial, y que un registro clínico atienda una sola cita.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_appointments_idempotency_key", "uq_appointments_attention", "uq_appointment_history_idempotency_key"],
});
