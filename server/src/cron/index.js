// Tareas programadas (ARCHITECTURE, "Procesos automáticos"): cada job declara nombre, horario (cron, en
// UTC) y handler. server.js las arranca con startCronJobs() salvo en desarrollo y pruebas. Un job que se
// está ejecutando no se solapa consigo mismo (noOverlap).
import cron from "node-cron";
import { logger } from "../common/configs/logger.config.js";
import { billingRetryJob } from "./jobs/billingRetry.job.js";
import { remindersDispatchJob } from "./jobs/remindersDispatch.job.js";

export const CRON_JOBS = Object.freeze([
  { name: "billing-retry", schedule: process.env.CRON_BILLING_RETRY || "*/10 * * * *", handler: billingRetryJob },
  { name: "reminders-dispatch", schedule: process.env.CRON_REMINDERS || "*/15 * * * *", handler: remindersDispatchJob },
]);

export const startCronJobs = () =>
  CRON_JOBS.map(({ name, schedule, handler }) => {
    if (!cron.validate(schedule)) throw new Error(`Horario inválido para la tarea ${name}: ${schedule}`);
    const task = cron.schedule(
      schedule,
      async () => {
        try {
          await handler();
        } catch (err) {
          logger.error(`[cron] ${name} falló: ${err.message}`);
        }
      },
      { name, timezone: "UTC", noOverlap: true }
    );
    logger.info(`[cron] ${name} programada (${schedule} UTC).`);
    return task;
  });
