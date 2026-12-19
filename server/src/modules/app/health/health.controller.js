// GET /api/app/health (DEC-030): pública, sin parámetros, sin datos. El motivo del fallo va solo al log.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ENV } from "../../../common/configs/env.config.js";
import { logger } from "../../../common/configs/logger.config.js";

const HEALTH_TIMEOUT_MS = 3000;

const pingDatabase = () =>
  Promise.race([
    prisma.$queryRaw`SELECT 1`,
    new Promise((_, reject) => setTimeout(() => reject(new Error("La BD no respondió en 3 s.")), HEALTH_TIMEOUT_MS)),
  ]);

export const healthController = async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const service = `${ENV.appName}-api`;
  try {
    await pingDatabase();
    return res.status(200).json({ status: "ok", service, database: "ok" });
  } catch (err) {
    logger.error(`Health check: ${err.message}`);
    return res.status(503).json({ status: "error", service, database: "down" });
  }
};
