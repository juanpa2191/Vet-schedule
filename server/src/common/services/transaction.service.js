// Utilidad única de transacción (ADR-0004, DEC-012, DEC-015). Prohibido prisma.$transaction
// fuera de este archivo: test/common/services/transaction.service.test.js lo hace cumplir.
//
// - REPEATABLE READ declarado en cada transacción.
// - Espera de bloqueo de 3 s (SET innodb_lock_wait_timeout): agotada → 503 (error.middleware).
// - withLockedTransaction bloquea con SELECT … FOR UPDATE como PRIMERA sentencia, en el orden de
//   LOCK_ORDER y por id ascendente, antes de entregar el tx.
// - Reintento del interbloqueo (hasta 2 veces) solo con { idempotent: true }.
import { prisma } from "../configs/prismaClient.js";
import { logger } from "../configs/logger.config.js";
import { isDeadlock } from "../utils/dbErrors.utils.js";
import { isId } from "../utils/id.utils.js";

/**
 * Orden fijo de bloqueo entre entidades: raíces del dominio (de la más externa a la más interna)
 * → documentos → perfil → usuario → catálogos → configuración. Una entidad nueva se agrega en su
 * posición y se registra en LOCKABLE (y se actualiza ADR-0004).
 */
export const LOCK_ORDER = Object.freeze([
  // — raíces del dominio del proyecto (DEC-043) —
  "CLINICA",
  "PROPIETARIO",
  "MASCOTA",
  "CITA",
  "REGISTRO_CLINICO",
  "TURNO_CAJA",
  "VENTA",
  "PRODUCTO",
  "ENTRADA_INVENTARIO",
  "RESOLUCION_FACTURACION",
  "PERFIL",
  "USUARIO",
  // — catálogos (DEC-019) —
  "ESPECIE",
  "RAZA",
  "VACUNA",
  "SERVICIO",
  "MUNICIPIO",
  // — configuración —
]);

/**
 * Tabla, columna id y tipo de id de cada entidad bloqueable. Nombres fijos: nunca vienen de la
 * petición. `idType`: "uuid" (tablas de datos, ADR-0014) o "int" (catálogos con id fijo).
 */
export const LOCKABLE = Object.freeze({
  CLINICA: { table: "tbl_clinics", idColumn: "cli_id", idType: "uuid" },
  PROPIETARIO: { table: "tbl_owners", idColumn: "own_id", idType: "uuid" },
  MASCOTA: { table: "tbl_pets", idColumn: "pet_id", idType: "uuid" },
  CITA: { table: "tbl_appointments", idColumn: "apt_id", idType: "uuid" },
  REGISTRO_CLINICO: { table: "tbl_clinical_records", idColumn: "clr_id", idType: "uuid" },
  PRODUCTO: { table: "tbl_products", idColumn: "prd_id", idType: "uuid" },
  TURNO_CAJA: { table: "tbl_cash_sessions", idColumn: "csh_id", idType: "uuid" },
  VENTA: { table: "tbl_sales", idColumn: "sal_id", idType: "uuid" },
  ENTRADA_INVENTARIO: { table: "tbl_stock_entries", idColumn: "sen_id", idType: "uuid" },
  RESOLUCION_FACTURACION: { table: "tbl_invoice_resolutions", idColumn: "irs_id", idType: "uuid" },
  PERFIL: { table: "tbl_profiles", idColumn: "pro_id", idType: "uuid" },
  USUARIO: { table: "tbl_users", idColumn: "use_id", idType: "uuid" },
  ESPECIE: { table: "tbl_species", idColumn: "spe_id", idType: "uuid" },
  RAZA: { table: "tbl_breeds", idColumn: "bre_id", idType: "uuid" },
  VACUNA: { table: "tbl_vaccines", idColumn: "vcn_id", idType: "uuid" },
  SERVICIO: { table: "tbl_services", idColumn: "svc_id", idType: "uuid" },
  MUNICIPIO: { table: "tbl_municipalities", idColumn: "mun_id", idType: "uuid" },
});

const normalizeIds = (entity, raw) => {
  if (LOCKABLE[entity].idType === "uuid") {
    const ids = [...new Set(raw.map((id) => (typeof id === "string" ? id.toLowerCase() : id)))];
    if (ids.some((id) => !isId(id))) throw new Error(`Id inválido para bloquear ${entity}.`);
    // UUID v7: el orden del texto es el de creación; cualquier orden fijo evita interbloqueos.
    return ids.sort();
  }
  const ids = [...new Set(raw.map(Number))];
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new Error(`Id inválido para bloquear ${entity}.`);
  }
  return ids.sort((a, b) => a - b);
};

export const LOCK_WAIT_TIMEOUT_SECONDS = 3;
const TRANSACTION_OPTIONS = Object.freeze({ isolationLevel: "RepeatableRead", maxWait: 5_000, timeout: 15_000 });
const MAX_DEADLOCK_RETRIES = 2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const prepare = (tx) => tx.$executeRawUnsafe(`SET SESSION innodb_lock_wait_timeout = ${LOCK_WAIT_TIMEOUT_SECONDS}`);

const normalizeLocks = (locks) => {
  const entities = Object.keys(locks ?? {});
  if (entities.length === 0) {
    throw new Error("withLockedTransaction necesita al menos una entidad a bloquear.");
  }
  for (const entity of entities) {
    if (!LOCK_ORDER.includes(entity) || !LOCKABLE[entity]) {
      throw new Error(`Entidad de bloqueo no registrada: ${entity}. Agrégala a LOCK_ORDER y LOCKABLE.`);
    }
  }
  return entities
    .sort((a, b) => LOCK_ORDER.indexOf(a) - LOCK_ORDER.indexOf(b))
    .map((entity) => {
      const raw = Array.isArray(locks[entity]) ? locks[entity] : [locks[entity]];
      return { entity, ids: normalizeIds(entity, raw) };
    });
};

const lockRows = async (tx, plan) => {
  const locked = {};
  for (const { entity, ids } of plan) {
    const { table, idColumn, idType } = LOCKABLE[entity];
    const placeholders = ids.map(() => "?").join(", ");
    const rows = await tx.$queryRawUnsafe(
      `SELECT ${idColumn} AS id FROM ${table} WHERE ${idColumn} IN (${placeholders}) ORDER BY ${idColumn} FOR UPDATE`,
      ...ids
    );
    locked[entity] = rows.map((row) => (idType === "uuid" ? String(row.id) : Number(row.id)));
  }
  return locked;
};

const runWithRetry = async (work, { idempotent = false } = {}) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(work, TRANSACTION_OPTIONS);
    } catch (err) {
      if (!idempotent || !isDeadlock(err) || attempt >= MAX_DEADLOCK_RETRIES) throw err;
      logger.warn(`Interbloqueo en una operación idempotente; reintento ${attempt + 1} de ${MAX_DEADLOCK_RETRIES}.`);
      await sleep(30 + Math.floor(Math.random() * 120));
    }
  }
};

/** Transacción sin bloqueo previo: crear, o una sola sentencia condicionada atómica. */
export const withTransaction = (fn, options = {}) =>
  runWithRetry(async (tx) => {
    await prepare(tx);
    return fn(tx);
  }, options);

/**
 * Transacción sobre registros existentes. `locks`: { ENTIDAD: id | [ids] }. La utilidad ordena y
 * bloquea antes de entregar el tx; `locked` trae los ids que existían ({ PERFIL: [3] }).
 */
export const withLockedTransaction = (locks, fn, options = {}) => {
  const plan = normalizeLocks(locks);
  return runWithRetry(async (tx) => {
    await prepare(tx);
    const locked = await lockRows(tx, plan);
    return fn(tx, locked);
  }, options);
};
