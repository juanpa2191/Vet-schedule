// Índices UNIQUE de la historia clínica (DEC-036). Ninguno lo provoca el usuario: id + tipo sostiene
// la FK de los subtipos, (cli_id, pet_id) la FK compuesta a la mascota, y las claves son internas.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_clinical_records_id_type", "uq_clinical_records_idempotency_key", "uq_clinical_record_history_idempotency_key", "uq_pets_clinic_pet", "uq_clinical_records_clinic_record"],
});
