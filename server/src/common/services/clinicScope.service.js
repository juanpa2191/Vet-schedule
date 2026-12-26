// Alcance de clínica central (ADR-0015, decisión 2). La clínica de la sesión viaja en un contexto por
// petición (AsyncLocalStorage) y la extensión de Prisma (configs/prismaClient.js) la suma a toda
// consulta sobre los modelos de CLINIC_SCOPED_MODELS. Falla cerrado: sin contexto, la consulta lanza.
//
// - runInClinicScope(cliId, fn): lo abre verifyToken con req.user.cliId; el cliente nunca lo envía.
// - runWithoutClinicScope(fn): solo en el área platform, en auth (login antes de saber la clínica) y
//   en el arranque (seed) y en las tareas programadas (src/cron/, para listar las clínicas).
//   test/common/services/clinicScope.guard.test.js lo vigila.
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Modelos con columna cli_id: las raíces del dominio, los usuarios, los perfiles y la propia clínica
 * (su clave es cli_id). Un modelo nuevo con cli_id se agrega aquí en el mismo cambio (el guardián
 * compara esta lista con schema.prisma).
 */
export const CLINIC_SCOPED_MODELS = Object.freeze([
  "tbl_clinics",
  "tbl_users",
  "tbl_profiles",
  "tbl_owners",
  "tbl_pets",
  "tbl_clinical_records",
  "tbl_appointments",
  "tbl_vaccines",
  "tbl_prescriptions",
  "tbl_products",
  "tbl_stock_entries",
  "tbl_stock_movements",
  "tbl_services",
  "tbl_billing_settings",
  "tbl_invoice_resolutions",
  "tbl_cash_sessions",
  "tbl_sales",
  "tbl_sale_lines",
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
]);

const SCOPED = new Set(CLINIC_SCOPED_MODELS);
const storage = new AsyncLocalStorage();

// Las consultas de Prisma son perezosas: se ejecutan al hacer `then`. Si fn devuelve una sin esperar,
// Promise.resolve la resuelve dentro del contexto; si no, correría fuera de él y fallaría cerrado.
const runWith = (store, fn) =>
  storage.run(store, () => {
    const result = fn();
    return result && typeof result.then === "function" ? Promise.resolve(result) : result;
  });

export const runInClinicScope = (cliId, fn) => {
  if (typeof cliId !== "string" || !cliId) throw new Error("runInClinicScope necesita el id de la clínica de la sesión.");
  return runWith(Object.freeze({ cliId }), fn);
};

export const runWithoutClinicScope = (fn) => runWith(Object.freeze({ unscoped: true }), fn);

/** Clínica del contexto actual, o null (sin contexto o fuera del alcance). */
export const currentClinicId = () => storage.getStore()?.cliId ?? null;

export class ClinicScopeError extends Error {
  constructor(message) {
    super(message);
    this.name = "ClinicScopeError";
  }
}

const WHERE_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);
const CREATE_OPERATIONS = new Set(["create", "createMany", "createManyAndReturn", "upsert"]);
const DATA_UPDATE_OPERATIONS = new Set(["update", "updateMany", "updateManyAndReturn", "upsert"]);

const toArray = (value) => {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
};

/** Suma cli_id en un AND de primer nivel: vale también para los where únicos (findUnique, update). */
const scopeWhere = (where, cliId) => ({ ...(where ?? {}), AND: [...toArray(where?.AND), { cli_id: cliId }] });

const scopeCreateData = (data, cliId, model) => {
  if (data.cli_id !== undefined && data.cli_id !== cliId) {
    throw new ClinicScopeError(`Se intentó crear en ${model} un registro de otra clínica.`);
  }
  return { ...data, cli_id: cliId };
};

const assertNoClinicChange = (data, cliId, model) => {
  if (data && data.cli_id !== undefined && data.cli_id !== cliId) {
    throw new ClinicScopeError(`Se intentó mover un registro de ${model} a otra clínica.`);
  }
};

/**
 * Devuelve los argumentos con el alcance de clínica aplicado. Exportada para probarla sin BD.
 * `store` es el contexto actual ({ cliId } | { unscoped: true } | undefined).
 */
export const applyClinicScope = ({ model, operation, args }, store) => {
  if (!SCOPED.has(model)) return args;
  if (store?.unscoped) return args;
  const cliId = store?.cliId;
  if (!cliId) {
    throw new ClinicScopeError(`Consulta a ${model}.${operation} sin clínica en el contexto (ADR-0015).`);
  }
  const next = { ...(args ?? {}) };
  if (WHERE_OPERATIONS.has(operation)) next.where = scopeWhere(next.where, cliId);
  if (operation === "upsert") {
    next.create = scopeCreateData(next.create ?? {}, cliId, model);
    assertNoClinicChange(next.update, cliId, model);
  } else if (CREATE_OPERATIONS.has(operation)) {
    next.data = Array.isArray(next.data) ? next.data.map((row) => scopeCreateData(row, cliId, model)) : scopeCreateData(next.data ?? {}, cliId, model);
  }
  if (DATA_UPDATE_OPERATIONS.has(operation) && operation !== "upsert") assertNoClinicChange(next.data, cliId, model);
  return next;
};

/** Extensión de Prisma: `prisma.$extends(clinicScopeExtension)`. */
export const clinicScopeExtension = {
  name: "clinicScope",
  query: {
    $allModels: {
      $allOperations({ model, operation, args, query }) {
        return query(applyClinicScope({ model, operation, args }, storage.getStore()));
      },
    },
  },
};
