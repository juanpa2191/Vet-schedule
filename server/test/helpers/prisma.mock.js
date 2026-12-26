// Mock de Prisma para los services. $transaction pasa una COPIA del mock (DEC-007): writeAudit
// rechaza el cliente global, así que un service que escriba la bitácora fuera del tx falla aquí.
import { jest } from "@jest/globals";
import { transactionRawMocks } from "./transaction.mock.js";

const MODEL_METHODS = ["findUnique", "findFirst", "findMany", "count", "create", "createMany", "update", "updateMany", "upsert", "deleteMany", "groupBy", "aggregate"];
const MODELS = [
  "tbl_users",
  "tbl_profiles",
  "tbl_status",
  "tbl_pages",
  "tbl_permissions",
  "tbl_profile_permissions",
  "tbl_page_permissions",
  "tbl_user_permissions",
  "tbl_sessions",
  "tbl_login_attempts",
  "tbl_audit_log",
  "tbl_clinics",
  "tbl_user_signatures",
  "tbl_species",
  "tbl_breeds",
  "tbl_vaccines",
  "tbl_owners",
  "tbl_data_consents",
  "tbl_pets",
  "tbl_clinical_records",
  "tbl_clinical_record_history",
  "tbl_consultations",
  "tbl_consultation_exams",
  "tbl_vaccinations",
  "tbl_dewormings",
  "tbl_prescriptions",
  "tbl_prescription_items",
  "tbl_appointments",
  "tbl_appointment_history",
  "tbl_products",
  "tbl_product_lots",
  "tbl_stock_entries",
  "tbl_stock_movements",
  "tbl_municipalities",
  "tbl_services",
  "tbl_billing_settings",
  "tbl_invoice_resolutions",
  "tbl_cash_sessions",
  "tbl_cash_movements",
  "tbl_sales",
  "tbl_sale_lines",
  "tbl_sale_payments",
  "tbl_credit_notes",
  "tbl_credit_note_lines",
  "tbl_electronic_documents",
  "tbl_clinic_hours",
  "tbl_clinic_closures",
  "tbl_vet_hours",
  "tbl_vet_absences",
  "tbl_reminder_settings",
  "tbl_reminders",
  "tbl_attachments",
  "tbl_whatsapp_accounts",
  "tbl_conversations",
  "tbl_conversation_messages",
];

export const createPrismaMock = () => {
  const mock = { ...transactionRawMocks(), $queryRaw: jest.fn(), $executeRaw: jest.fn() };
  for (const model of MODELS) {
    mock[model] = Object.fromEntries(MODEL_METHODS.map((method) => [method, jest.fn()]));
  }
  mock.tbl_audit_log.createMany.mockResolvedValue({ count: 1 });
  mock.$transaction = jest.fn((fn) => fn({ ...mock }));
  return mock;
};
