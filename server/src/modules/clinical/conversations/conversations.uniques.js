// Índices UNIQUE de la bandeja de WhatsApp (DEC-036). Todos los mantiene el servidor: el id de WhatsApp
// (un reintento de Meta no duplica, DOM-35), una cuenta por clínica y un id de número por cuenta, una
// conversación por contacto, la clave de idempotencia (runIdempotent) y la ruta del archivo. (cli_id, …)
// sostiene las FK compuestas; uq_reminders_clinic_reminder la del aviso de origen de un mensaje.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {
    uq_whatsapp_accounts_clinic: "La clínica ya tiene un número de WhatsApp conectado.",
    uq_whatsapp_accounts_phone_number: "Ese número de WhatsApp ya está conectado a otra cuenta.",
  },
  internal: [
    "uq_conversations_clinic_contact",
    "uq_conversations_clinic_conversation",
    "uq_conversation_messages_provider_id",
    "uq_conversation_messages_idempotency_key",
    "uq_conversation_messages_file_key",
    "uq_reminders_clinic_reminder",
  ],
});
