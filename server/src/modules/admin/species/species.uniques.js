// Índices UNIQUE de tbl_species (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_species_name_active: "Ya existe una especie con ese nombre." },
  internal: ["uq_species_idempotency_key"],
});
