// Único acceso a la base de datos (DEC-001). Dentro de una transacción se usa solo el `tx`
// que entrega transaction.service.js.
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";
import { ENV } from "./env.config.js";
import { parseDatabaseUrl } from "./dbUrl.config.js";

const adapter = new PrismaMariaDb({
  ...parseDatabaseUrl(ENV.databaseUrl),
  connectionLimit: ENV.dbConnectionLimit,
  // DEC-009: la sesión MySQL trabaja en UTC. Nunca quitar estas dos opciones.
  timezone: "+00:00",
  initSql: "SET time_zone = '+00:00'",
});

export const prisma = new PrismaClient({ adapter });
