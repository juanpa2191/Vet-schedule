// Índices UNIQUE de la consulta (DEC-036). Los dos los mantiene el servidor: uno sostiene la FK al
// registro base y el otro, un sistema por consulta (se reescriben juntos al guardar).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_consultations_record", "uq_consultation_exams_system"],
});
