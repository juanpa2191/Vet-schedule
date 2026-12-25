// Datos de la clínica (ADR-0005, decisión 1). Una clínica en la v1: se consulta y se edita la de la
// sesión, nunca otra. Sin crear ni eliminar. Auditoría funcional: cambia lo que sale en la fórmula.
import { prisma } from "../../../common/configs/prismaClient.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { notFound } from "../../../common/utils/httpError.utils.js";

const AUDITED_FIELDS = ["cli_name", "cli_tax_id", "cli_address", "cli_city", "cli_phone", "cli_email", "cli_timezone", "cli_inventory_expiry_days", "cli_deworm_internal_days", "cli_deworm_external_days"];
const NOT_FOUND = "No se encontró la clínica.";

const CLINIC_SELECT = Object.freeze({
  cli_id: true,
  cli_name: true,
  cli_tax_id: true,
  cli_address: true,
  cli_city: true,
  cli_phone: true,
  cli_email: true,
  cli_timezone: true,
  cli_inventory_expiry_days: true,
  cli_deworm_internal_days: true,
  cli_deworm_external_days: true,
  cli_update_at: true,
  updated_by_user: USER_NAME_SELECT,
});

const toDto = (row) => ({
  cliId: row.cli_id,
  name: row.cli_name,
  taxId: row.cli_tax_id,
  address: row.cli_address,
  city: row.cli_city,
  phone: row.cli_phone,
  email: row.cli_email,
  timezone: row.cli_timezone,
  inventoryExpiryDays: row.cli_inventory_expiry_days,
  dewormInternalDays: row.cli_deworm_internal_days,
  dewormExternalDays: row.cli_deworm_external_days,
  updatedAt: row.cli_update_at,
  updatedByName: userFullName(row.updated_by_user),
});

export const getClinicSettings = async ({ cliId }) => {
  const row = await prisma.tbl_clinics.findUnique({ where: { cli_id: cliId }, select: CLINIC_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  return toDto(row);
};

/**
 * `inventoryExpiryDays` (ADR-0016, decisión 10): con cuántos días de anticipación un lote aparece "por
 * vencer". `dewormInternalDays` y `dewormExternalDays` (ADR-0021, decisión 3): los días que suma la próxima
 * desparasitación sugerida. Opcionales: sin ellos se conserva lo que tenía la clínica.
 */
export const saveClinicSettings = ({ name, taxId, address, city, phone, email, timezone, inventoryExpiryDays, dewormInternalDays, dewormExternalDays, ctx }) =>
  withLockedTransaction(
    { CLINICA: ctx.cliId },
    async (tx) => {
      const before = await tx.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId } });
      if (!before) throw notFound(NOT_FOUND);
      const data = {
        cli_name: name,
        cli_tax_id: taxId,
        cli_address: address,
        cli_city: city,
        cli_phone: phone,
        cli_email: email || null,
        cli_timezone: timezone,
        cli_inventory_expiry_days: inventoryExpiryDays ?? before.cli_inventory_expiry_days,
        cli_deworm_internal_days: dewormInternalDays ?? before.cli_deworm_internal_days,
        cli_deworm_external_days: dewormExternalDays ?? before.cli_deworm_external_days,
      };
      const changes = diffFields(before, data, AUDITED_FIELDS);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_clinics.update({ where: { cli_id: ctx.cliId }, data: { ...data, cli_update_by: ctx.useId } });
      await writeAudit(tx, { entity: AUDIT_ENTITIES.CLINIC, recordId: ctx.cliId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
      return { message: "Datos de la clínica actualizados." };
    },
    // Fija un estado final: repetirla deja el mismo resultado (DEC-015).
    { idempotent: true }
  );
