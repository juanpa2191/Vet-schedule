// Índices UNIQUE de tbl_pets (DEC-036). El microchip repetido lo responde antes el service con la
// mascota existente; el número de historia lo asigna el servidor bajo el bloqueo de la clínica.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {
    uq_pets_clinic_microchip_active: "Ese microchip ya está registrado en otra mascota.",
    uq_pets_clinic_record_number: "Ese número de historia ya existe. Vuelve a intentarlo.",
  },
  internal: ["uq_pets_idempotency_key"],
});
