// Arranque (DEC-011): no arranca sin JWT_SECRET (env.config.js), aprovisiona la BD en desarrollo
// (DEC-037), prueba la conexión, verifica el catálogo de estados (DEC-025) y registra los errores
// de proceso para que el gestor (PM2) reinicie limpio.
import "./src/bootstrap/loadEnv.js";
import { ENV } from "./src/common/configs/env.config.js";
import { logger } from "./src/common/configs/logger.config.js";
import { provisionDatabase } from "./src/bootstrap/dbProvision.js";

process.on("uncaughtException", (err) => {
  logger.error(`uncaughtException: ${err.stack || err.message}`);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  logger.error(`unhandledRejection: ${reason?.stack || reason}`);
  process.exit(1);
});

const start = async () => {
  if (ENV.dbAutoSetup) {
    await provisionDatabase({ databaseUrl: ENV.databaseUrl, log: (msg) => logger.info(`[db] ${msg}`) });
  }

  // Prisma y la app se importan después del aprovisionamiento: la BD ya existe.
  const { prisma } = await import("./src/common/configs/prismaClient.js");
  const { diffStatusCatalog } = await import("./src/common/constants/status.constants.js");

  if (ENV.dbAutoSetup) {
    const { runSeed } = await import("./prisma/seed.js");
    await runSeed(prisma, { log: (msg) => logger.info(`[seed] ${msg}`) });
  }

  const statusRows = await prisma.tbl_status.findMany({ select: { sta_id: true, sta_key: true } });
  const differences = diffStatusCatalog(statusRows);
  if (differences.length) {
    throw new Error(`El catálogo de estados de la BD no coincide con status.constants.js: ${differences.join("; ")}`);
  }

  const { createApp } = await import("./app.js");
  const server = createApp().listen(ENV.port, () => {
    logger.info(`API escuchando en http://localhost:${ENV.port}/api (${ENV.nodeEnv})`);
  });

  // Tareas programadas (reintento de facturación electrónica): no en desarrollo ni en pruebas.
  const cronTasks = [];
  if (!["development", "test"].includes(ENV.nodeEnv)) {
    const { startCronJobs } = await import("./src/cron/index.js");
    cronTasks.push(...startCronJobs());
  }

  const shutdown = async (signal) => {
    for (const task of cronTasks) task.stop();
    logger.info(`${signal}: cerrando el servidor.`);
    server.close();
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

start().catch((err) => {
  logger.error(`No se pudo arrancar: ${err.message}`);
  process.exit(1);
});
