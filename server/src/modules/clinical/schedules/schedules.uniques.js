// Índices UNIQUE del horario de atención (DEC-036): solo las claves de idempotencia de cierres y ausencias.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_clinic_closures_idempotency_key", "uq_vet_absences_idempotency_key"],
});
