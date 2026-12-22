// Índices UNIQUE de tbl_profiles (DEC-036). El nombre es único dentro de la clínica (ADR-0015);
// uq_profiles_name_active era el índice global anterior, que 0025_multi_clinic.sql quitó.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_profiles_clinic_name_active: "Ya existe un perfil con ese nombre." },
  internal: ["uq_profiles_name_active", "uq_profiles_idempotency_key", "uq_profiles_clinic_profile", "uq_profiles_clinic_base_key"],
});
