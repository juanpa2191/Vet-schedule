// Aprovisionamiento de la BD (DEC-037): crea la base si no existe, aplica database/bdtemplate.sql
// la primera vez y después las migraciones pendientes en orden numérico, registrando cada archivo
// con su huella en tbl_schema_migrations.
//
// Lo llama server.js al arrancar en desarrollo (DB_AUTO_SETUP) y `npm run db:setup` a mano.
// En producción no corre solo: allí las migraciones se aplican con respaldo previo (STACK.md).
//
// Excepción declarada a DEC-001: usa el driver `mariadb` directo porque ejecuta scripts DDL de
// varias sentencias antes de que exista el esquema que Prisma necesita. No es acceso a datos de
// negocio y no se importa desde ningún service.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mariadb from "mariadb";
import { SERVER_ROOT } from "./loadEnv.js";
import { parseDatabaseUrl } from "../common/configs/dbUrl.config.js";
import { newId } from "../common/utils/id.utils.js";

const DATABASE_DIR = path.resolve(SERVER_ROOT, "../database");
const BASE_SCRIPT = "bdtemplate.sql";
const MIGRATIONS_DIR = path.join(DATABASE_DIR, "migrations");
const MIGRATION_FILE = /^\d{4}_[\w-]+\.sql$/;

// Huella sobre el contenido con fin de línea normalizado: un checkout con CRLF en Windows no
// debe parecer una migración editada.
const checksumOf = (sql) => crypto.createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");

const readScript = (filePath) => {
  const sql = fs.readFileSync(filePath, "utf8");
  return { sql, checksum: checksumOf(sql) };
};

export const listMigrationFiles = () =>
  fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => MIGRATION_FILE.test(name))
    .sort((a, b) => a.localeCompare(b));

const connectionErrorHint = (err) => {
  if (err.code === "ER_ACCESS_DENIED_ERROR") return "usuario o contraseña incorrectos en DATABASE_URL";
  if (err.code === "ECONNREFUSED") return "MySQL no responde en el host y puerto de DATABASE_URL";
  return err.message;
};

const ensureDatabase = async (config, log) => {
  let conn;
  try {
    // Sin `database`: la base todavía puede no existir.
    conn = await mariadb.createConnection({ ...config, database: undefined });
  } catch (err) {
    throw new Error(`No se pudo conectar a MySQL: ${connectionErrorHint(err)}. Revisa server/.env.`, { cause: err });
  }
  try {
    const rows = await conn.query("SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?", [config.database]);
    if (rows.length === 0) {
      await conn.query(`CREATE DATABASE \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
      log(`Base de datos ${config.database} creada.`);
    }
  } finally {
    await conn.end();
  }
};

const ensureMigrationsTable = (conn) =>
  conn.query(`
    CREATE TABLE IF NOT EXISTS \`tbl_schema_migrations\` (
      \`scm_id\` char(36) NOT NULL,
      \`scm_name\` varchar(255) NOT NULL,
      \`scm_checksum\` char(64) NOT NULL,
      \`scm_applied_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`scm_id\`),
      UNIQUE INDEX \`uq_schema_migrations_name\` (\`scm_name\`)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci`);

const applyScript = async (conn, name, { sql, checksum }) => {
  // El DDL de MySQL confirma solo; la transacción protege las semillas (INSERT) de un fallo a medias.
  await conn.beginTransaction();
  try {
    await conn.query(sql);
    await conn.query("INSERT INTO tbl_schema_migrations (scm_id, scm_name, scm_checksum) VALUES (?, ?, ?)", [newId(), name, checksum]);
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw new Error(`Falló ${name}: ${err.sqlMessage || err.message}`, { cause: err });
  }
};

/**
 * Deja la BD al día. Devuelve los scripts aplicados en esta corrida.
 * Lanza (y el servidor no arranca) si una migración ya aplicada cambió de contenido o si la base
 * tiene tablas que no creó este proceso.
 */
export const provisionDatabase = async ({ databaseUrl, log = console.log }) => {
  const config = parseDatabaseUrl(databaseUrl);
  await ensureDatabase(config, log);

  const conn = await mariadb.createConnection({ ...config, multipleStatements: true, timezone: "+00:00" });
  const applied = [];
  try {
    await conn.query("SET time_zone = '+00:00'");
    await ensureMigrationsTable(conn);

    const rows = await conn.query("SELECT scm_name, scm_checksum FROM tbl_schema_migrations");
    const done = new Map(rows.map((row) => [row.scm_name, row.scm_checksum]));

    if (!done.has(BASE_SCRIPT)) {
      const tables = await conn.query(
        "SELECT COUNT(*) AS total FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME <> 'tbl_schema_migrations'",
        [config.database]
      );
      if (Number(tables[0].total) > 0) {
        throw new Error(
          `La base ${config.database} ya tiene tablas que no registró el aprovisionamiento. ` +
            "Usa una base vacía en DATABASE_URL o aplica las migraciones a mano."
        );
      }
      await applyScript(conn, BASE_SCRIPT, readScript(path.join(DATABASE_DIR, BASE_SCRIPT)));
      applied.push(BASE_SCRIPT);
    }

    for (const name of listMigrationFiles()) {
      const script = readScript(path.join(MIGRATIONS_DIR, name));
      if (done.has(name)) {
        if (done.get(name) !== script.checksum) {
          throw new Error(`La migración ${name} ya se aplicó y su contenido cambió. Una migración aplicada no se edita: crea otra.`);
        }
        continue;
      }
      await applyScript(conn, name, script);
      applied.push(name);
    }
  } finally {
    await conn.end();
  }

  if (applied.length > 0) {
    log(`Aplicado en la BD: ${applied.join(", ")}.`);
  }
  return applied;
};
