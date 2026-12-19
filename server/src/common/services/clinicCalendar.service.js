// "Hoy" de la clínica de la sesión, en su zona horaria (ADR-0005; DOMAIN_STANDARD, "Fechas").
import { prisma } from "../configs/prismaClient.js";
import { todayInTimezone } from "../utils/date.utils.js";

/** Fecha de hoy de la clínica ("AAAA-MM-DD"). `db` puede ser la transacción en curso. */
export const clinicToday = async (cliId, db = prisma) => {
  const clinic = await db.tbl_clinics.findUnique({ where: { cli_id: cliId }, select: { cli_timezone: true } });
  return todayInTimezone(clinic?.cli_timezone ?? "UTC");
};
