// Índices UNIQUE de la configuración y las numeraciones (DEC-036).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_invoice_resolutions_active: "Ya hay una numeración activa de ese tipo. Recarga la página e intenta de nuevo." },
  internal: ["uq_billing_settings_clinic", "uq_invoice_resolutions_clinic_resolution", "uq_invoice_resolutions_idempotency_key"],
});
