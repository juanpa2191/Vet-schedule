// Índices UNIQUE de las ventas (DEC-036). La atención cobrada tiene mensaje propio; los demás son
// internos (numeración bajo bloqueo, claves compuestas de las FK y claves de idempotencia).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {
    uq_sale_lines_charged_attention: "Esta atención ya se cobró en otra venta.",
  },
  internal: [
    "uq_sales_clinic_sale",
    "uq_sales_clinic_number",
    "uq_sales_idempotency_key",
    "uq_sales_confirm_idempotency_key",
    "uq_sale_lines_clinic_line",
    "uq_sale_lines_order",
  ],
});
