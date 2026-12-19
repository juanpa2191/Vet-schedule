// Índices UNIQUE de tbl_owners (DEC-036). El duplicado de documento lo responde antes el service con
// el propietario existente; este mensaje cubre la carrera entre dos altas simultáneas.
import { defineUniques } from "../../../common/constants/uniqueConstraints.constants.js";

export default defineUniques({
  messages: { uq_owners_clinic_document_active: "Ya existe un propietario con ese documento." },
  internal: ["uq_owners_clinic_owner", "uq_owners_idempotency_key"],
});
