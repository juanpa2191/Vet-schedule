// Índices UNIQUE de los recordatorios (DEC-036). uq_reminders_source descarta en la BD un aviso repetido
// (DOM-28); uq_reminders_resent_from impide reenviar dos veces el mismo; la configuración es una por clínica.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {
    uq_reminders_resent_from: "Este recordatorio ya se reenvió.",
  },
  internal: ["uq_reminders_source", "uq_reminder_settings_clinic", "uq_appointments_clinic_appointment"],
});
