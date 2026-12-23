// Índices UNIQUE de los productos y sus lotes (DEC-036). El nombre y el código los responde antes el
// service con un mensaje propio; estos cubren la carrera entre dos altas simultáneas.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {
    uq_products_clinic_name: "Ya existe un producto con ese nombre y esa presentación.",
    uq_products_clinic_code: "Ya existe un producto con ese código.",
    uq_product_lots_number: "Ese lote ya existe para el producto.",
  },
  internal: ["uq_products_clinic_product", "uq_products_idempotency_key", "uq_product_lots_product_lot", "uq_product_lots_default"],
});
