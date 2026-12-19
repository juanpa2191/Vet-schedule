// Usuarios: CRUD complejo (contraseña, perfil asignado, sesiones). Auditoría funcional.
// Reglas sobre uno mismo (ADR-0003, decisión 11; ADR-0001, decisión 12): nadie se elimina ni se
// desactiva, y la propia contraseña se cambia solo por /auth/update_password.
import bcrypt from "bcryptjs";
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS, INACTIVE_STATUS, STATUS_NAMES } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { revokeSession } from "../../../common/services/session.service.js";
import { containsFilter, countByStatus, filtersWhere, idFilter, paginate, resolveOrderBy } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { BCRYPT_ROUNDS } from "../../auth/auth.service.js";
import { newId } from "../../../common/utils/id.utils.js";
import { parseSignatureImage, toDataUrl } from "./usersTerms.js";

const AUDITED_FIELDS = ["use_name", "use_lastname", "use_email", "pro_id", "use_professional_card", "sta_id", "use_password"];
const NOT_FOUND = "No se encontró el usuario.";

export const USER_SORT_FIELDS = Object.freeze({
  name: (dir) => [{ use_name: dir }, { use_lastname: dir }, { use_id: "asc" }],
  email: (dir) => [{ use_email: dir }, { use_id: "asc" }],
  profile: (dir) => [{ tbl_profiles: { pro_name: dir } }, { use_id: "asc" }],
  updatedAt: (dir) => [{ use_update_at: dir }, { use_id: "asc" }],
});

const USER_SELECT = Object.freeze({
  use_id: true,
  use_name: true,
  use_lastname: true,
  use_email: true,
  pro_id: true,
  use_professional_card: true,
  sta_id: true,
  use_update_at: true,
  use_update_by: true,
  tbl_profiles: { select: { pro_name: true } },
  tbl_user_signatures: { select: { usg_update_at: true } },
  updated_by_user: USER_NAME_SELECT,
});

// Nunca sale el hash de la contraseña ni otro secreto (API_STANDARD, "Respuestas").
const toDto = (row) => ({
  useId: row.use_id,
  name: row.use_name,
  lastname: row.use_lastname,
  fullName: `${row.use_name} ${row.use_lastname}`,
  email: row.use_email,
  proId: row.pro_id,
  profileName: row.tbl_profiles?.pro_name ?? null,
  professionalCard: row.use_professional_card ?? null,
  hasSignature: Boolean(row.tbl_user_signatures),
  staId: row.sta_id,
  statusName: STATUS_NAMES[row.sta_id],
  updatedAt: row.use_update_at,
  updatedBy: row.use_update_by,
  updatedByName: userFullName(row.updated_by_user),
});

const listWhere = ({ name, email, proId }, cliId) =>
  filtersWhere({ cli_id: cliId, sta_id: { not: DELETED_STATUS } }, [
    name ? { OR: [containsFilter("use_name", name), containsFilter("use_lastname", name)] } : null,
    containsFilter("use_email", email),
    idFilter("pro_id", proId),
  ]);

export const paginationUsers = async ({ staId, sortField, sortOrder, first, rows, page, limit, ...filters }, { cliId }) => {
  const where = listWhere(filters, cliId);
  const orderBy = resolveOrderBy(USER_SORT_FIELDS, sortField, sortOrder, "name");
  const [result, statusCounts] = await Promise.all([
    paginate(prisma.tbl_users, { where: staId ? { AND: [where, { sta_id: staId }] } : where, select: USER_SELECT, orderBy }, { first, rows, page, limit }),
    countByStatus(prisma.tbl_users, where),
  ]);
  return { ...result, results: result.results.map(toDto), statusCounts };
};

export const getUser = async (useId, { cliId }) => {
  const row = await prisma.tbl_users.findFirst({ where: { use_id: useId, cli_id: cliId, sta_id: { not: DELETED_STATUS } }, select: USER_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  return toDto(row);
};

const assertEmailAvailable = async (tx, email, exceptId) => {
  const duplicate = await tx.tbl_users.findFirst({
    where: { use_email: email, sta_id: { not: DELETED_STATUS }, ...(exceptId ? { use_id: { not: exceptId } } : {}) },
    select: { use_id: true },
  });
  if (duplicate) throw httpError(409, "Ya existe un usuario con ese correo.");
};

/** El perfil asignado debe estar activo, o ser el que el usuario ya tenía (CRUD_STANDARD, paso 3). */
const assertProfileAssignable = async (tx, proId, currentProId) => {
  const profile = await tx.tbl_profiles.findUnique({ where: { pro_id: proId }, select: { sta_id: true } });
  if (!profile || profile.sta_id === DELETED_STATUS) throw httpError(400, "El perfil seleccionado no existe.");
  if (profile.sta_id !== ACTIVE_STATUS && proId !== currentProId) throw httpError(400, "El perfil seleccionado está inactivo.");
};

/** Existe, no está eliminado y es de la clínica de la sesión (ADR-0005: fuera del alcance, 404). */
const isInScope = (row, ctx) => Boolean(row) && row.sta_id !== DELETED_STATUS && row.cli_id === ctx.cliId;

const idempotencyTarget = {
  model: "tbl_users",
  keyField: "use_idempotency_key",
  hashField: "use_idempotency_hash",
  ownerField: "use_create_by",
  replay: (row) => ({ message: "Usuario creado.", useId: row.use_id }),
};

const createUser = ({ data, password, ctx, idempotencyKey }) =>
  runIdempotent({
    target: idempotencyTarget,
    key: idempotencyKey,
    ownerId: ctx.useId,
    // La contraseña nunca entra en la huella (DEC-016).
    payload: { name: data.use_name, lastname: data.use_lastname, email: data.use_email, proId: data.pro_id },
    execute: async (idempotencyData) => {
      // bcrypt antes de abrir la transacción: nada lento con el bloqueo tomado (ADR-0004, decisión 9).
      const passwordHash = await bcrypt.hash(String(password), BCRYPT_ROUNDS);
      return withLockedTransaction({ PERFIL: data.pro_id }, async (tx) => {
        await assertProfileAssignable(tx, data.pro_id, null);
        await assertEmailAvailable(tx, data.use_email);
        const created = await tx.tbl_users.create({
          data: {
            use_id: newId(),
            cli_id: ctx.cliId,
            ...data,
            ...idempotencyData,
            use_password: passwordHash,
            sta_id: ACTIVE_STATUS,
            use_create_by: ctx.useId,
            use_update_by: ctx.useId,
          },
          select: { use_id: true },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.USER,
          recordId: created.use_id,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: diffFields({}, { ...data, sta_id: ACTIVE_STATUS }, AUDITED_FIELDS),
        });
        return { message: "Usuario creado.", useId: created.use_id };
      });
    },
  });

const updateUser = async ({ useId, data, password, ctx }) => {
  if (password && useId === ctx.useId) {
    throw httpError(400, "Tu propia contraseña se cambia desde Cambiar contraseña, dando la actual.");
  }
  const passwordHash = password ? await bcrypt.hash(String(password), BCRYPT_ROUNDS) : null;

  return withLockedTransaction(
    { PERFIL: data.pro_id, USUARIO: useId },
    async (tx) => {
      const before = await tx.tbl_users.findUnique({ where: { use_id: useId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      await assertProfileAssignable(tx, data.pro_id, before.pro_id);
      await assertEmailAvailable(tx, data.use_email, useId);

      const update = { ...data, ...(passwordHash ? { use_password: passwordHash } : {}) };
      await tx.tbl_users.update({ where: { use_id: useId }, data: { ...update, use_update_by: ctx.useId } });

      const changes = diffFields(before, update, AUDITED_FIELDS);
      if (changes.length) {
        await writeAudit(tx, { entity: AUDIT_ENTITIES.USER, recordId: useId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
      }
      if (passwordHash) {
        // Un administrador cambió la contraseña: se cierran todas las sesiones del usuario (DEC-002).
        await revokeSession(tx, useId);
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.SESSION,
          recordId: useId,
          operation: AUDIT_OPERATIONS.SESSION_REVOKED,
          ctx,
          changes: [{ field: "motivo", oldValue: null, newValue: "Contraseña cambiada por un administrador" }],
        });
      }
      return { message: "Usuario actualizado." };
    },
    // Fija un estado final: repetirla completa deja el mismo resultado (DEC-015).
    { idempotent: true }
  );
};

/** Crea (useId ausente) o edita. `save` no toca el estado. */
export const saveUser = ({ useId, name, lastname, email, proId, professionalCard, password, ctx, idempotencyKey }) => {
  const data = { use_name: name, use_lastname: lastname, use_email: email, pro_id: proId, use_professional_card: professionalCard || null };
  return useId ? updateUser({ useId, data, password, ctx }) : createUser({ data, password, ctx, idempotencyKey });
};

const revokeAllWithAudit = async (tx, useId, ctx, reason) => {
  await revokeSession(tx, useId);
  await writeAudit(tx, {
    entity: AUDIT_ENTITIES.SESSION,
    recordId: useId,
    operation: AUDIT_OPERATIONS.SESSION_REVOKED,
    ctx,
    changes: [{ field: "motivo", oldValue: null, newValue: reason }],
  });
};

export const changeStatusUser = async ({ useId, staId, ctx }) => {
  if (useId === ctx.useId && staId !== ACTIVE_STATUS) {
    throw httpError(403, "No puedes desactivar tu propio usuario.");
  }
  return withLockedTransaction(
    { USUARIO: useId },
    async (tx) => {
      const before = await tx.tbl_users.findUnique({ where: { use_id: useId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      if (before.sta_id === staId) return { message: "El usuario ya tenía ese estado." };
      await tx.tbl_users.update({ where: { use_id: useId }, data: { sta_id: staId, use_update_by: ctx.useId } });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.USER,
        recordId: useId,
        operation: AUDIT_OPERATIONS.CHANGE_STATUS,
        ctx,
        changes: diffFields(before, { sta_id: staId }, AUDITED_FIELDS),
      });
      if (staId === INACTIVE_STATUS) await revokeAllWithAudit(tx, useId, ctx, "Usuario desactivado");
      return { message: staId === ACTIVE_STATUS ? "Usuario activado." : "Usuario desactivado." };
    },
    { idempotent: true }
  );
};

/** Eliminación lógica con evidencia (DEC-006). Nadie se elimina a sí mismo. */
export const deleteUser = async ({ useId, ctx }) => {
  if (useId === ctx.useId) throw httpError(403, "No puedes eliminar tu propio usuario.");
  return withLockedTransaction({ USUARIO: useId }, async (tx) => {
    const before = await tx.tbl_users.findUnique({ where: { use_id: useId } });
    if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
    await tx.tbl_users.update({
      where: { use_id: useId },
      data: { sta_id: DELETED_STATUS, use_delete_by: ctx.useId, use_delete_at: new Date(), use_update_by: ctx.useId },
    });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.USER,
      recordId: useId,
      operation: AUDIT_OPERATIONS.DELETE,
      ctx,
      changes: diffFields(before, { sta_id: DELETED_STATUS }, AUDITED_FIELDS),
    });
    await revokeAllWithAudit(tx, useId, ctx, "Usuario eliminado");
    return { message: "Usuario eliminado." };
  });
};

/** Firma del usuario para la pantalla de usuarios (solo con permiso de edición). */
export const getUserSignature = async ({ useId, ctx }) => {
  const user = await prisma.tbl_users.findFirst({
    where: { use_id: useId, cli_id: ctx.cliId, sta_id: { not: DELETED_STATUS } },
    select: { tbl_user_signatures: { select: { usg_image: true, usg_mime: true, usg_update_at: true } } },
  });
  if (!user) throw notFound(NOT_FOUND);
  const signature = user.tbl_user_signatures;
  return signature
    ? { hasSignature: true, image: toDataUrl(signature.usg_mime, signature.usg_image), updatedAt: signature.usg_update_at }
    : { hasSignature: false, image: null, updatedAt: null };
};

/** Carga o reemplaza la firma (ADR-0005, decisión 5). Valida el contenido antes de abrir la transacción. */
export const saveUserSignature = async ({ useId, image, ctx }) => {
  let parsed;
  try {
    parsed = parseSignatureImage(image);
  } catch (err) {
    throw httpError(400, err.message);
  }
  return withLockedTransaction(
    { USUARIO: useId },
    async (tx) => {
      const user = await tx.tbl_users.findUnique({ where: { use_id: useId }, select: { sta_id: true, cli_id: true } });
      if (!isInScope(user, ctx)) throw notFound(NOT_FOUND);
      const current = await tx.tbl_user_signatures.findUnique({ where: { use_id: useId }, select: { usg_size: true } });
      const data = { usg_image: parsed.buffer, usg_mime: parsed.mime, usg_size: parsed.size, usg_update_by: ctx.useId };
      if (current) {
        await tx.tbl_user_signatures.update({ where: { use_id: useId }, data });
      } else {
        await tx.tbl_user_signatures.create({ data: { usg_id: newId(), use_id: useId, ...data, usg_create_by: ctx.useId } });
      }
      // La imagen no va a la bitácora: solo que cambió y su tamaño.
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.USER,
        recordId: useId,
        operation: AUDIT_OPERATIONS.UPDATE,
        ctx,
        changes: [{ field: "firma", oldValue: current ? `imagen de ${current.usg_size} bytes` : null, newValue: `imagen de ${parsed.size} bytes` }],
      });
      return { message: current ? "Firma reemplazada." : "Firma guardada." };
    },
    { idempotent: true }
  );
};
