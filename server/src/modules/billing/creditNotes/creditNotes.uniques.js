// Índices UNIQUE de las notas crédito (DEC-036): todos internos (numeración bajo bloqueo, clave
// compuesta de las FK, una línea de venta por nota y la clave de idempotencia).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_credit_notes_clinic_note", "uq_credit_notes_clinic_number", "uq_credit_notes_idempotency_key", "uq_credit_note_lines_line"],
});
