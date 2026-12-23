// Índices UNIQUE de las entradas y los movimientos del inventario (DEC-036): todos internos (claves de
// idempotencia y la clave compuesta que sostiene la FK de los movimientos a su entrada).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_stock_entries_clinic_entry", "uq_stock_entries_idempotency_key", "uq_stock_entries_void_idempotency_key", "uq_stock_movements_idempotency_key"],
});
