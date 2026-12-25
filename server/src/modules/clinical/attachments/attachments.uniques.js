// Índices UNIQUE de los adjuntos (DEC-036). Todos los mantiene el servidor: la ruta interna la genera él,
// la clave de idempotencia la resuelve runIdempotent y (cli_id, att_id) sostiene la FK de la foto de la mascota.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_attachments_clinic_attachment", "uq_attachments_storage_key", "uq_attachments_idempotency_key"],
});
