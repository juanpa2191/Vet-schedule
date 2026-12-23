// Índices UNIQUE de los documentos electrónicos (DEC-036): internos (uno por venta o nota y número).
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: {},
  internal: ["uq_electronic_documents_sale", "uq_electronic_documents_note", "uq_electronic_documents_number"],
});
