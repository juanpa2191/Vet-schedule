// Reúne los índices UNIQUE de cada módulo (DEC-036). Un módulo con <módulo>.uniques.js se registra aquí;
// el test de catálogos falla si un archivo queda sin registrar o si un UNIQUE de database/ no está declarado.
import { CORE_UNIQUES, mergeUniques } from "../common/constants/uniqueConstraints.constants.js";
import authUniques from "./auth/auth.uniques.js";
import usersUniques from "./security/users/users.uniques.js";
import profilesUniques from "./security/profiles/profiles.uniques.js";
import permissionsUniques from "./security/permissions/permissions.uniques.js";
import speciesUniques from "./admin/species/species.uniques.js";
import breedsUniques from "./admin/breeds/breeds.uniques.js";
import vaccinesUniques from "./admin/vaccines/vaccines.uniques.js";
import ownersUniques from "./clinical/owners/owners.uniques.js";
import petsUniques from "./clinical/pets/pets.uniques.js";
import clinicalRecordsUniques from "./clinical/clinicalRecords/clinicalRecords.uniques.js";
import consultationsUniques from "./clinical/consultations/consultations.uniques.js";
import vaccinationsUniques from "./clinical/vaccinations/vaccinations.uniques.js";
import dewormingsUniques from "./clinical/dewormings/dewormings.uniques.js";
import attachmentsUniques from "./clinical/attachments/attachments.uniques.js";
import prescriptionsUniques from "./clinical/prescriptions/prescriptions.uniques.js";
import appointmentsUniques from "./clinical/appointments/appointments.uniques.js";
import schedulesUniques from "./clinical/schedules/schedules.uniques.js";
import remindersUniques from "./clinical/reminders/reminders.uniques.js";
import conversationsUniques from "./clinical/conversations/conversations.uniques.js";
import productsUniques from "./inventory/products/products.uniques.js";
import stockMovementsUniques from "./inventory/stockMovements/stockMovements.uniques.js";
import clinicsUniques from "./platform/clinics/clinics.uniques.js";
import servicesUniques from "./admin/services/services.uniques.js";
import municipalitiesUniques from "./admin/municipalities/municipalities.uniques.js";
import billingSettingsUniques from "./billing/billingSettings/billingSettings.uniques.js";
import cashSessionsUniques from "./billing/cashSessions/cashSessions.uniques.js";
import salesUniques from "./billing/sales/sales.uniques.js";
import creditNotesUniques from "./billing/creditNotes/creditNotes.uniques.js";
import electronicDocumentsUniques from "./billing/electronicDocuments/electronicDocuments.uniques.js";

export const UNIQUES = mergeUniques(
  CORE_UNIQUES,
  authUniques,
  usersUniques,
  profilesUniques,
  permissionsUniques,
  speciesUniques,
  breedsUniques,
  vaccinesUniques,
  ownersUniques,
  petsUniques,
  clinicalRecordsUniques,
  consultationsUniques,
  vaccinationsUniques,
  dewormingsUniques,
  attachmentsUniques,
  prescriptionsUniques,
  appointmentsUniques,
  schedulesUniques,
  remindersUniques,
  conversationsUniques,
  productsUniques,
  stockMovementsUniques,
  clinicsUniques,
  servicesUniques,
  municipalitiesUniques,
  billingSettingsUniques,
  cashSessionsUniques,
  salesUniques,
  creditNotesUniques,
  electronicDocumentsUniques
);
