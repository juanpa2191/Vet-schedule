// Recordatorios al propietario (ADR-0018, decisión 8): cada 15 minutos crea los avisos que vencen y envía
// los pendientes de cada clínica con recordatorios activos, dentro de su alcance. Un fallo en una clínica
// no detiene a las demás.
import { prisma } from "../../common/configs/prismaClient.js";
import { logger } from "../../common/configs/logger.config.js";
import { runInClinicScope, runWithoutClinicScope } from "../../common/services/clinicScope.service.js";
import { runClinicReminders } from "../../modules/clinical/reminders/reminders.service.js";

/** Clínicas con recordatorios activos: la única lectura entre clínicas (sin alcance). */
const clinicsWithReminders = () =>
  runWithoutClinicScope(async () => {
    const rows = await prisma.tbl_reminder_settings.findMany({ where: { rst_enabled: true }, select: { cli_id: true } });
    return rows.map((row) => row.cli_id);
  });

export const remindersDispatchJob = async () => {
  const clinics = await clinicsWithReminders();
  for (const cliId of clinics) {
    // Autor de sistema: el envío no escribe bitácora; el aviso mismo es la evidencia.
    const ctx = { useId: null, cliId, ip: null, operationId: `cron-reminders-${Date.now()}` };
    try {
      const result = await runInClinicScope(cliId, () => runClinicReminders(ctx));
      if (result.created || result.sent || result.failed) logger.info(`[cron] recordatorios de ${cliId}: ${result.created} nuevos, ${result.sent} enviados, ${result.failed} fallidos.`);
    } catch (err) {
      logger.error(`[cron] recordatorios de ${cliId} fallaron: ${err.message}`);
    }
  }
};
