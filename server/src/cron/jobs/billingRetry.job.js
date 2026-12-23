// Reintento de facturas y notas crédito electrónicas pendientes (ADR-0017, decisión 12). Recorre las
// clínicas en modo electrónico y, dentro del alcance de cada una, reenvía lo pendiente o con error de
// envío. Un fallo en una clínica no detiene a las demás.
import { prisma } from "../../common/configs/prismaClient.js";
import { logger } from "../../common/configs/logger.config.js";
import { runInClinicScope, runWithoutClinicScope } from "../../common/services/clinicScope.service.js";
import { retryPendingDocuments } from "../../modules/billing/electronicDocuments/electronicDocuments.service.js";

/** Clínicas con documentos por reenviar: la única lectura entre clínicas (sin alcance). */
const clinicsWithPending = () =>
  runWithoutClinicScope(async () => {
    const rows = await prisma.tbl_electronic_documents.findMany({
      where: { edc_status: { in: ["PENDING", "SEND_ERROR"] } },
      distinct: ["cli_id"],
      select: { cli_id: true },
    });
    return rows.map((row) => row.cli_id);
  });

export const billingRetryJob = async () => {
  const clinics = await clinicsWithPending();
  for (const cliId of clinics) {
    // Autor de sistema: el envío no escribe bitácora; el contexto solo lleva la clínica.
    const ctx = { useId: null, cliId, ip: null, operationId: `cron-billing-${Date.now()}` };
    try {
      const { pending, sent } = await runInClinicScope(cliId, () => retryPendingDocuments(ctx));
      if (pending) logger.info(`[cron] facturación electrónica de ${cliId}: ${sent} de ${pending} reenviados.`);
    } catch (err) {
      logger.error(`[cron] reintento de facturación de ${cliId} falló: ${err.message}`);
    }
  }
};
