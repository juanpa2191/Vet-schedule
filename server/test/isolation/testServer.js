// Arranque de las pruebas de aislamiento: base nueva (se borra la de DATABASE_URL), esquema con el mismo
// aprovisionador del desarrollo y del CI (DEC-037), seed, y la app real escuchando en un puerto libre.
// Los módulos del servidor se importan dentro de startTestServer: así leen el entorno de setupEnv.js.
import { rmSync } from "node:fs";
import mariadb from "mariadb";
import { parseDatabaseUrl } from "../../src/common/configs/dbUrl.config.js";

const silent = () => {};

/** Borra la base de DATABASE_URL. provisionDatabase la vuelve a crear vacía (DEC-037). */
const dropDatabase = async (databaseUrl) => {
  const config = parseDatabaseUrl(databaseUrl);
  const conn = await mariadb.createConnection({ ...config, database: undefined });
  try {
    // parseDatabaseUrl ya exige que el nombre sea solo letras, números y _.
    await conn.query(`DROP DATABASE IF EXISTS \`${config.database}\``);
  } finally {
    await conn.end();
  }
};

/** Devuelve { baseUrl, close }. close() apaga el servidor y desconecta Prisma. */
export const startTestServer = async () => {
  const databaseUrl = process.env.DATABASE_URL;
  await dropDatabase(databaseUrl);
  // Archivos subidos (DEC-049): la carpeta temporal de setupEnv.js empieza vacía y se borra al cerrar.
  rmSync(process.env.FILES_DIR, { recursive: true, force: true });

  const { provisionDatabase } = await import("../../src/bootstrap/dbProvision.js");
  await provisionDatabase({ databaseUrl, log: silent });

  const { prisma } = await import("../../src/common/configs/prismaClient.js");
  const { runSeed } = await import("../../prisma/seed.js");
  await runSeed(prisma, { log: silent });

  const { createApp } = await import("../../app.js");
  const server = await new Promise((resolve, reject) => {
    const listening = createApp().listen(0, "127.0.0.1", () => resolve(listening));
    listening.on("error", reject);
  });
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      // Las conexiones keep-alive de fetch mantendrían vivo el servidor.
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
      await prisma.$disconnect();
      rmSync(process.env.FILES_DIR, { recursive: true, force: true });
    },
  };
};
