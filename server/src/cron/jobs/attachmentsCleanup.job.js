// Limpieza de archivos sin fila (ADR-0020, decisión 6). Un archivo se escribe antes de la transacción que
// crea su fila; si el proceso se cae entre los dos pasos, el archivo queda huérfano. Esta tarea borra los
// archivos de FILES_DIR con más de 24 horas que no tienen fila en tbl_attachments ni en
// tbl_conversation_messages (archivos recibidos por WhatsApp, ADR-0023), y los temporales de escrituras
// interrumpidas. Lee las filas sin alcance de clínica: recorre la carpeta de todas.
import { prisma } from "../../common/configs/prismaClient.js";
import { logger } from "../../common/configs/logger.config.js";
import { runWithoutClinicScope } from "../../common/services/clinicScope.service.js";
import { deleteFile, listStoredFiles } from "../../common/services/fileStorage.service.js";

export const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;
const BATCH = 500;

/** Claves de la lista que ya tienen fila (la única lectura entre clínicas). */
const keysWithRow = (keys) =>
  runWithoutClinicScope(async () => {
    const found = new Set();
    for (let start = 0; start < keys.length; start += BATCH) {
      const batch = keys.slice(start, start + BATCH);
      const rows = await prisma.tbl_attachments.findMany({ where: { att_storage_key: { in: batch } }, select: { att_storage_key: true } });
      for (const row of rows) found.add(row.att_storage_key);
      const messages = await prisma.tbl_conversation_messages.findMany({ where: { cms_file_key: { in: batch } }, select: { cms_file_key: true } });
      for (const row of messages) found.add(row.cms_file_key);
    }
    return found;
  });

export const attachmentsCleanupJob = async (now = new Date()) => {
  const { files, temporaries } = await listStoredFiles({ olderThan: new Date(now.getTime() - ORPHAN_AGE_MS) });
  const known = await keysWithRow(files.map((file) => file.key));
  const orphans = files.filter((file) => !known.has(file.key));
  for (const file of orphans) await deleteFile(file.key);
  if (orphans.length || temporaries) {
    logger.info(`[cron] attachments-cleanup: ${orphans.length} archivos sin fila y ${temporaries} temporales borrados.`);
  }
  return { deleted: orphans.length, temporaries };
};
