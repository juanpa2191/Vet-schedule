// Índices UNIQUE de tbl_breeds (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_breeds_species_name_active: "Ya existe una raza con ese nombre en la especie." },
  internal: ["uq_breeds_species_breed", "uq_breeds_idempotency_key"],
});
