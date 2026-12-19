// Índices UNIQUE de la fórmula (DEC-036). Los mantiene el servidor: la FK al registro base, el número
// consecutivo por clínica (asignado bajo el bloqueo de la clínica) y el orden de los medicamentos (se
// reescriben juntos al guardar).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_prescriptions_record", "uq_prescriptions_clinic_number", "uq_prescription_items_order"],
});
