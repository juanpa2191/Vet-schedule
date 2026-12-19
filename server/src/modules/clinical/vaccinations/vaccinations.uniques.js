// Índices UNIQUE de la vacunación (DEC-036). Lo mantiene el servidor: sostiene la FK al registro base.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_vaccinations_record"],
});
