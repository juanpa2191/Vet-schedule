// Perfiles: módulo de referencia de CRUD (CRUD_STANDARD). Ante una duda de forma, se copia este.
// Auditoría funcional (ADR-0002, decisión 9: permisos, perfiles y estado de usuarios).
// Perfiles por clínica (ADR-0015, decisión 5): el alcance lo pone la extensión de Prisma; la creación
// lleva además la clínica de la sesión.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS, INACTIVE_STATUS, STATUS_NAMES } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import {
  containsFilter,
  countByStatus,
  filtersWhere,
  idFilter,
  MAX_ROWS,
  paginate,
  resolveOrderBy,
} from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { BASE_PROFILE_KEYS } from "../../../common/constants/platform.constants.js";

const AUDITED_FIELDS = ["pro_name", "pro_description", "sta_id"];
const NOT_FOUND = "No se encontró el perfil.";

export const PROFILE_SORT_FIELDS = Object.freeze({
  name: (dir) => [{ pro_name: dir }, { pro_id: "asc" }],
  updatedAt: (dir) => [{ pro_update_at: dir }, { pro_id: "asc" }],
  status: (dir) => [{ sta_id: dir }, { pro_name: "asc" }],
});

const PROFILE_SELECT = Object.freeze({
  pro_id: true,
  pro_name: true,
  pro_description: true,
  sta_id: true,
  pro_update_at: true,
  pro_update_by: true,
  updated_by_user: USER_NAME_SELECT,
  _count: { select: { tbl_users: { where: { sta_id: { not: DELETED_STATUS } } } } },
});

const toDto = (row) => ({
  proId: row.pro_id,
  name: row.pro_name,
  description: row.pro_description,
  staId: row.sta_id,
  statusName: STATUS_NAMES[row.sta_id],
  usersCount: row._count?.tbl_users ?? 0,
  updatedAt: row.pro_update_at,
  updatedBy: row.pro_update_by,
  updatedByName: userFullName(row.updated_by_user),
});

const listWhere = ({ name, description, proId }) =>
  filtersWhere({ sta_id: { not: DELETED_STATUS } }, [
    containsFilter("pro_name", name),
    containsFilter("pro_description", description),
    idFilter("pro_id", proId),
  ]);

export const paginationProfiles = async ({ staId, sortField, sortOrder, first, rows, page, limit, ...filters }) => {
  const where = listWhere(filters);
  const orderBy = resolveOrderBy(PROFILE_SORT_FIELDS, sortField, sortOrder, "name");
  const [result, statusCounts] = await Promise.all([
    paginate(prisma.tbl_profiles, { where: staId ? { AND: [where, { sta_id: staId }] } : where, select: PROFILE_SELECT, orderBy }, { first, rows, page, limit }),
    countByStatus(prisma.tbl_profiles, where),
  ]);
  return { ...result, results: result.results.map(toDto), statusCounts };
};

export const getProfile = async (proId) => {
  const row = await prisma.tbl_profiles.findFirst({ where: { pro_id: proId, sta_id: { not: DELETED_STATUS } }, select: PROFILE_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  return toDto(row);
};

/** Selector (DEC-018): solo activos, más includeId si no está eliminado; sin paginar, tope fijo. */
export const getProfilesSelect = async ({ includeId }) => {
  const rows = await prisma.tbl_profiles.findMany({
    where: {
      OR: [{ sta_id: ACTIVE_STATUS }, ...(includeId ? [{ pro_id: includeId, sta_id: { not: DELETED_STATUS } }] : [])],
    },
    select: { pro_id: true, pro_name: true, sta_id: true },
    orderBy: { pro_name: "asc" },
    take: MAX_ROWS,
  });
  return rows.map((row) => ({ value: row.pro_id, label: row.pro_name, staId: row.sta_id }));
};

const assertNameAvailable = async (tx, name, exceptId) => {
  const duplicate = await tx.tbl_profiles.findFirst({
    where: { pro_name: name, sta_id: { not: DELETED_STATUS }, ...(exceptId ? { pro_id: { not: exceptId } } : {}) },
    select: { pro_id: true },
  });
  if (duplicate) throw httpError(409, "Ya existe un perfil con ese nombre.");
};

const idempotencyTarget = {
  model: "tbl_profiles",
  keyField: "pro_idempotency_key",
  hashField: "pro_idempotency_hash",
  ownerField: "pro_create_by",
  replay: (row) => ({ message: "Perfil creado.", proId: row.pro_id }),
};

/** Crea (proId 0 o ausente) o edita. `save` no toca el estado (DEC-020). */
export const saveProfile = async ({ proId, name, description, ctx, idempotencyKey }) => {
  const data = { pro_name: name, pro_description: description || null };

  if (!proId) {
    return runIdempotent({
      target: idempotencyTarget,
      key: idempotencyKey,
      ownerId: ctx.useId,
      payload: { name, description: data.pro_description },
      execute: (idempotencyData) =>
        withTransaction(async (tx) => {
          await assertNameAvailable(tx, name);
          const created = await tx.tbl_profiles.create({
            data: { pro_id: newId(), cli_id: ctx.cliId, ...data, ...idempotencyData, sta_id: ACTIVE_STATUS, pro_create_by: ctx.useId, pro_update_by: ctx.useId },
            select: { pro_id: true },
          });
          await writeAudit(tx, {
            entity: AUDIT_ENTITIES.PROFILE,
            recordId: created.pro_id,
            operation: AUDIT_OPERATIONS.CREATE,
            ctx,
            changes: diffFields({}, { ...data, sta_id: ACTIVE_STATUS }, AUDITED_FIELDS),
          });
          return { message: "Perfil creado.", proId: created.pro_id };
        }),
    });
  }

  return withLockedTransaction(
    { PERFIL: proId },
    async (tx) => {
      const before = await tx.tbl_profiles.findUnique({ where: { pro_id: proId } });
      if (!before || before.sta_id === DELETED_STATUS) throw notFound(NOT_FOUND);
      await assertNameAvailable(tx, name, proId);
      await tx.tbl_profiles.update({ where: { pro_id: proId }, data: { ...data, pro_update_by: ctx.useId } });
      const changes = diffFields(before, data, AUDITED_FIELDS);
      if (changes.length) {
        await writeAudit(tx, { entity: AUDIT_ENTITIES.PROFILE, recordId: proId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
      }
      return { message: "Perfil actualizado." };
    },
    { idempotent: true }
  );
};

// Toda clínica conserva su perfil Administrador (y la plataforma el suyo): no se desactiva ni se elimina (ADR-0015).
const PROTECTED_BASE_KEYS = new Set([BASE_PROFILE_KEYS.ADMIN, BASE_PROFILE_KEYS.PLATFORM]);
const assertNotProtected = (profile, action) => {
  if (PROTECTED_BASE_KEYS.has(profile.pro_base_key)) throw httpError(409, `No se puede ${action} el perfil Administrador de la clínica.`);
};

const activeUsersCount = (tx, proId) => tx.tbl_users.count({ where: { pro_id: proId, sta_id: { not: DELETED_STATUS } } });

const usersInUseError = (count, action) =>
  httpError(409, `No se puede ${action} el perfil: tiene ${count} ${count === 1 ? "usuario asignado" : "usuarios asignados"}.`);

export const changeStatusProfile = ({ proId, staId, ctx }) =>
  withLockedTransaction(
    { PERFIL: proId },
    async (tx) => {
      const before = await tx.tbl_profiles.findUnique({ where: { pro_id: proId } });
      if (!before || before.sta_id === DELETED_STATUS) throw notFound(NOT_FOUND);
      if (before.sta_id === staId) return { message: "El perfil ya tenía ese estado." };
      if (staId === INACTIVE_STATUS) assertNotProtected(before, "desactivar");
      if (staId === INACTIVE_STATUS) {
        const count = await activeUsersCount(tx, proId);
        if (count > 0) throw usersInUseError(count, "desactivar");
      }
      await tx.tbl_profiles.update({ where: { pro_id: proId }, data: { sta_id: staId, pro_update_by: ctx.useId } });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.PROFILE,
        recordId: proId,
        operation: AUDIT_OPERATIONS.CHANGE_STATUS,
        ctx,
        changes: diffFields(before, { sta_id: staId }, AUDITED_FIELDS),
      });
      return { message: staId === ACTIVE_STATUS ? "Perfil activado." : "Perfil desactivado." };
    },
    { idempotent: true }
  );

/** Eliminación lógica con evidencia (DEC-006). Ya eliminado o inexistente → 404; en uso → 409. */
export const deleteProfile = ({ proId, ctx }) =>
  withLockedTransaction({ PERFIL: proId }, async (tx) => {
    const before = await tx.tbl_profiles.findUnique({ where: { pro_id: proId } });
    if (!before || before.sta_id === DELETED_STATUS) throw notFound(NOT_FOUND);
    assertNotProtected(before, "eliminar");
    const count = await activeUsersCount(tx, proId);
    if (count > 0) throw usersInUseError(count, "eliminar");
    await tx.tbl_profiles.update({
      where: { pro_id: proId },
      data: { sta_id: DELETED_STATUS, pro_delete_by: ctx.useId, pro_delete_at: new Date(), pro_update_by: ctx.useId },
    });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.PROFILE,
      recordId: proId,
      operation: AUDIT_OPERATIONS.DELETE,
      ctx,
      changes: diffFields(before, { sta_id: DELETED_STATUS }, AUDITED_FIELDS),
    });
    return { message: "Perfil eliminado." };
  });
