// Asignación de permisos a perfiles y excepciones por usuario (ADR-0003, DEC-026, DEC-008).
// Toda concesión o revocación se audita, una fila por permiso, como cambio del permiso efectivo.
import { prisma } from "../../../common/configs/prismaClient.js";
import { DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { PERMISSIONS } from "../../../common/constants/permissions.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { combineEffective } from "../../../common/services/effectivePermissions.service.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { currentClinicId } from "../../../common/services/clinicScope.service.js";
import { PLATFORM_CLINIC_ID, isPlatformOnlyPermission } from "../../../common/constants/platform.constants.js";

/**
 * Los permisos de la plataforma (ADR-0015) solo se ven y se asignan desde la clínica Plataforma: el
 * administrador de una clínica no puede darse permisos para crear clínicas ni gestionar especies.
 */
const isVisibleFor = (cliId) => (perId) => cliId === PLATFORM_CLINIC_ID || !isPlatformOnlyPermission(perId);

export const getCatalog = () => PERMISSIONS;

/** Páginas con sus permisos, para pintar la pantalla de asignación. */
const loadPermissionTree = async (client = prisma) => {
  const pages = await client.tbl_pages.findMany({
    orderBy: [{ pag_order: "asc" }, { pag_id: "asc" }],
    select: {
      pag_id: true,
      pag_parent: true,
      pag_name: true,
      pag_type: true,
      tbl_permissions: { select: { per_id: true, per_key: true, per_name: true }, orderBy: { per_id: "asc" } },
    },
  });
  const orphans = await client.tbl_permissions.findMany({
    where: { pag_id: null },
    select: { per_id: true, per_key: true, per_name: true },
    orderBy: { per_id: "asc" },
  });
  return { pages, orphans };
};

const shapeTree = ({ pages, orphans }, decorate, visible = isVisibleFor(currentClinicId())) => {
  const toPermission = (perm) => ({ perId: perm.per_id, key: perm.per_key, name: perm.per_name, ...decorate(perm.per_id) });
  const visiblePermissions = (list) => list.filter((perm) => visible(perm.per_id));
  const groups = pages
    .filter((page) => page.pag_type === "group")
    .map((group) => ({
      pagId: group.pag_id,
      name: group.pag_name,
      pages: pages
        .filter((page) => page.pag_parent === group.pag_id && visiblePermissions(page.tbl_permissions).length > 0)
        .map((page) => ({ pagId: page.pag_id, name: page.pag_name, permissions: visiblePermissions(page.tbl_permissions).map(toPermission) })),
    }))
    .filter((group) => group.pages.length > 0);
  if (visiblePermissions(orphans).length) {
    groups.push({ pagId: null, name: "Otros", pages: [{ pagId: null, name: "Sin página", permissions: visiblePermissions(orphans).map(toPermission) }] });
  }
  return groups;
};

const assertKnownPermissions = async (tx, perIds, cliId) => {
  if (perIds.length === 0) return;
  if (!perIds.every(isVisibleFor(cliId))) throw httpError(400, "La lista contiene permisos que no existen.");
  const found = await tx.tbl_permissions.count({ where: { per_id: { in: perIds } } });
  if (found !== perIds.length) throw httpError(400, "La lista contiene permisos que no existen.");
};

const permissionKeys = async (tx, perIds) => {
  if (perIds.length === 0) return new Map();
  const rows = await tx.tbl_permissions.findMany({ where: { per_id: { in: perIds } }, select: { per_id: true, per_key: true } });
  return new Map(rows.map((row) => [row.per_id, row.per_key]));
};

const auditPermissionChanges = async (tx, { entity, recordId, added, removed, ctx }) => {
  const keys = await permissionKeys(tx, [...added, ...removed]);
  for (const [list, operation] of [
    [added, AUDIT_OPERATIONS.ASSIGN],
    [removed, AUDIT_OPERATIONS.REVOKE],
  ]) {
    if (list.length === 0) continue;
    await writeAudit(tx, {
      entity,
      recordId,
      operation,
      ctx,
      changes: list.map((perId) => ({
        field: keys.get(perId) ?? String(perId),
        oldValue: operation === AUDIT_OPERATIONS.ASSIGN ? "no" : "sí",
        newValue: operation === AUDIT_OPERATIONS.ASSIGN ? "sí" : "no",
      })),
    });
  }
};

// — Perfil —

export const getProfilePermissions = async (proId) => {
  const profile = await prisma.tbl_profiles.findFirst({
    where: { pro_id: proId, sta_id: { not: DELETED_STATUS } },
    select: { pro_id: true, pro_name: true, tbl_profile_permissions: { select: { per_id: true } } },
  });
  if (!profile) throw notFound("No se encontró el perfil.");
  const assigned = new Set(profile.tbl_profile_permissions.map((row) => row.per_id));
  return {
    proId: profile.pro_id,
    name: profile.pro_name,
    groups: shapeTree(await loadPermissionTree(), (perId) => ({ assigned: assigned.has(perId) })),
  };
};

/** Reemplaza el conjunto de permisos del perfil (fija un estado final: idempotente). */
export const saveProfilePermissions = ({ proId, perIds, ctx }) =>
  withLockedTransaction(
    { PERFIL: proId },
    async (tx) => {
      const profile = await tx.tbl_profiles.findUnique({ where: { pro_id: proId }, select: { sta_id: true } });
      if (!profile || profile.sta_id === DELETED_STATUS) throw notFound("No se encontró el perfil.");
      const desired = [...new Set(perIds)];
      await assertKnownPermissions(tx, desired, ctx.cliId);

      const current = new Set((await tx.tbl_profile_permissions.findMany({ where: { pro_id: proId } })).map((row) => row.per_id));
      const added = desired.filter((perId) => !current.has(perId));
      const removed = [...current].filter((perId) => !desired.includes(perId));

      if (removed.length) await tx.tbl_profile_permissions.deleteMany({ where: { pro_id: proId, per_id: { in: removed } } });
      if (added.length) await tx.tbl_profile_permissions.createMany({ data: added.map((perId) => ({ pro_id: proId, per_id: perId })) });
      await auditPermissionChanges(tx, { entity: AUDIT_ENTITIES.PROFILE_PERMISSION, recordId: proId, added, removed, ctx });
      return { message: "Permisos del perfil actualizados." };
    },
    { idempotent: true }
  );

// — Usuario (DEC-026) —

// Solo usuarios de la clínica de la sesión (ADR-0005): otro alcance responde 404.
const loadUserForPermissions = (client, useId, cliId) =>
  client.tbl_users.findFirst({
    where: { use_id: useId, cli_id: cliId, sta_id: { not: DELETED_STATUS } },
    select: {
      use_id: true,
      use_name: true,
      use_lastname: true,
      pro_id: true,
      tbl_profiles: { select: { pro_name: true, tbl_profile_permissions: { select: { per_id: true } } } },
      tbl_user_permissions: { select: { per_id: true, usp_granted: true } },
    },
  });

/**
 * Cada permiso dice de dónde sale: `fromProfile` (lo da el perfil), `exception` ("granted" |
 * "denied" | null) y `effective`.
 */
const exceptionLabel = (exceptions, perId) => {
  if (!exceptions.has(perId)) return null;
  return exceptions.get(perId) ? "granted" : "denied";
};

export const getUserPermissions = async (useId, { cliId }) => {
  const user = await loadUserForPermissions(prisma, useId, cliId);
  if (!user) throw notFound("No se encontró el usuario.");
  const profileSet = new Set(user.tbl_profiles.tbl_profile_permissions.map((row) => row.per_id));
  const exceptions = new Map(user.tbl_user_permissions.map((row) => [row.per_id, Number(row.usp_granted) === 1]));
  const effective = combineEffective(profileSet, user.tbl_user_permissions);
  return {
    useId: user.use_id,
    fullName: `${user.use_name} ${user.use_lastname}`,
    profileName: user.tbl_profiles.pro_name,
    groups: shapeTree(await loadPermissionTree(), (perId) => ({
      fromProfile: profileSet.has(perId),
      exception: exceptionLabel(exceptions, perId),
      effective: effective.has(perId),
    })),
  };
};

/**
 * Traduce el conjunto deseado de la pantalla a excepciones (DEC-026): deseado y el perfil no lo da →
 * concede; no deseado y el perfil lo da → niega; lo demás → sin excepción. Sin excepciones redundantes.
 */
export const desiredToExceptions = (profileSet, desired) => {
  const desiredSet = new Set(desired);
  const exceptions = [];
  for (const perId of desiredSet) if (!profileSet.has(perId)) exceptions.push({ per_id: perId, usp_granted: 1 });
  for (const perId of profileSet) if (!desiredSet.has(perId)) exceptions.push({ per_id: perId, usp_granted: 0 });
  return exceptions;
};

export const saveUserPermissions = ({ useId, perIds, ctx }) =>
  withLockedTransaction(
    { USUARIO: useId },
    async (tx) => {
      const user = await loadUserForPermissions(tx, useId, ctx.cliId);
      if (!user) throw notFound("No se encontró el usuario.");
      const desired = [...new Set(perIds)];
      await assertKnownPermissions(tx, desired, ctx.cliId);

      const profileSet = new Set(user.tbl_profiles.tbl_profile_permissions.map((row) => row.per_id));
      const before = combineEffective(profileSet, user.tbl_user_permissions);
      const exceptions = desiredToExceptions(profileSet, desired);

      await tx.tbl_user_permissions.deleteMany({ where: { use_id: useId } });
      if (exceptions.length) {
        await tx.tbl_user_permissions.createMany({ data: exceptions.map((row) => ({ ...row, use_id: useId })) });
      }

      const after = combineEffective(profileSet, exceptions);
      const added = [...after].filter((perId) => !before.has(perId));
      const removed = [...before].filter((perId) => !after.has(perId));
      await auditPermissionChanges(tx, { entity: AUDIT_ENTITIES.USER_PERMISSION, recordId: useId, added, removed, ctx });
      return { message: "Permisos del usuario actualizados." };
    },
    { idempotent: true }
  );
