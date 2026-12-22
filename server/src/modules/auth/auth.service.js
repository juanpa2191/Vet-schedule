// Autenticación (ADR-0001, DEC-002, DEC-003, DEC-008).
import bcrypt from "bcryptjs";
import { prisma } from "../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../common/services/transaction.service.js";
import {
  AUDIT_ENTITIES,
  AUDIT_OPERATIONS,
  anonymousContext,
  writeAudit,
  writeAuditEvent,
} from "../../common/services/audit.service.js";
import { runWithoutClinicScope } from "../../common/services/clinicScope.service.js";
import { createSession, revokeSession, revokeSessionByKey, rotateRefreshToken } from "../../common/services/session.service.js";
import { getEffectivePermissionIds } from "../../common/services/effectivePermissions.service.js";
import { httpError } from "../../common/utils/httpError.utils.js";
import { newId } from "../../common/utils/id.utils.js";

export const BCRYPT_ROUNDS = 10;
export const FAILURES_PER_LOCK = 5;
const BASE_LOCK_MS = 15 * 60 * 1000;
const MAX_LOCK_MS = 24 * 60 * 60 * 1000;

// Mismo mensaje para usuario inexistente, contraseña incorrecta, inactivo o bloqueado (DEC-003).
export const INVALID_CREDENTIALS = "Correo o contraseña incorrectos.";

// Hash de relleno: si el usuario no existe se compara igual, para que el tiempo no lo delate.
let dummyHash;
const getDummyHash = () => {
  dummyHash ??= bcrypt.hashSync("relleno-para-tiempo-uniforme-0", BCRYPT_ROUNDS);
  return dummyHash;
};

/** 15 min el primer bloqueo, el doble cada bloqueo siguiente, con tope de 24 h. */
export const lockDurationFor = (lockCount) => Math.min(BASE_LOCK_MS * 2 ** Math.max(lockCount - 1, 0), MAX_LOCK_MS);

const failLogin = async (ctx, recordId, reason) => {
  await writeAuditEvent({
    entity: AUDIT_ENTITIES.AUTH,
    recordId,
    operation: AUDIT_OPERATIONS.LOGIN_FAILED,
    ctx,
    changes: [{ field: "motivo", oldValue: null, newValue: reason }],
  });
  throw httpError(401, INVALID_CREDENTIALS);
};

/** Cuenta un fallo y, cada FAILURES_PER_LOCK fallos seguidos, bloquea la cuenta. */
export const registerFailedLogin = (useId, ctx, reason) =>
  withLockedTransaction({ USUARIO: useId }, async (tx) => {
    const attempts = await tx.tbl_login_attempts.upsert({
      where: { use_id: useId },
      create: { lat_id: newId(), use_id: useId, lat_failed_count: 1 },
      update: { lat_failed_count: { increment: 1 } },
    });
    const changes = [{ field: "motivo", oldValue: null, newValue: reason }];
    await writeAudit(tx, { entity: AUDIT_ENTITIES.AUTH, recordId: useId, operation: AUDIT_OPERATIONS.LOGIN_FAILED, ctx, changes });

    if (attempts.lat_failed_count % FAILURES_PER_LOCK === 0) {
      const lockCount = attempts.lat_lock_count + 1;
      const lockedUntil = new Date(Date.now() + lockDurationFor(lockCount));
      await tx.tbl_login_attempts.update({
        where: { use_id: useId },
        data: { lat_lock_count: lockCount, lat_locked_until: lockedUntil },
      });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.AUTH,
        recordId: useId,
        operation: AUDIT_OPERATIONS.ACCOUNT_LOCKED,
        ctx,
        changes: [{ field: "bloqueada_hasta", oldValue: null, newValue: lockedUntil }],
      });
    }
  });

// El login aún no sabe la clínica: busca el correo en todas (es único en la base, ADR-0015, decisión 7).
const findLoginUser = (email) =>
  runWithoutClinicScope(() =>
    prisma.tbl_users.findFirst({
      where: { use_email: email, sta_id: { not: DELETED_STATUS } },
      select: { use_id: true, use_password: true, sta_id: true, tbl_login_attempts: true, tbl_clinics: { select: { sta_id: true } } },
    })
  );

export const login = async ({ email, password, ip, userAgent }) => {
  const ctx = anonymousContext(ip);
  const user = await findLoginUser(email);

  if (!user) {
    await bcrypt.compare(String(password), getDummyHash());
    return failLogin(ctx, null, "Usuario inexistente");
  }

  const lockedUntil = user.tbl_login_attempts?.lat_locked_until;
  if (lockedUntil && lockedUntil > new Date()) {
    // Durante el bloqueo ni la contraseña correcta entra, y el reintento no alarga el bloqueo.
    await bcrypt.compare(String(password), getDummyHash());
    return failLogin(ctx, user.use_id, "Cuenta bloqueada");
  }

  const valid = await bcrypt.compare(String(password), user.use_password);
  const clinicActive = user.tbl_clinics?.sta_id === ACTIVE_STATUS;
  if (!valid || user.sta_id !== ACTIVE_STATUS || !clinicActive) {
    let reason = "Contraseña incorrecta";
    if (valid) reason = user.sta_id === ACTIVE_STATUS ? "Clínica suspendida" : "Usuario inactivo";
    await registerFailedLogin(user.use_id, ctx, reason);
    throw httpError(401, INVALID_CREDENTIALS);
  }

  const session = await withTransaction(async (tx) => {
    await tx.tbl_login_attempts.deleteMany({ where: { use_id: user.use_id } });
    const created = await createSession(tx, { useId: user.use_id, ip, userAgent });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.AUTH,
      recordId: user.use_id,
      operation: AUDIT_OPERATIONS.LOGIN,
      ctx: { ...ctx, useId: user.use_id },
    });
    return created;
  });

  return { useId: user.use_id, ...session };
};

/** Renueva la sesión con el refresh de la cookie. null → 401. */
export const refresh = ({ refreshToken, ip }) => rotateRefreshToken(refreshToken, { ip });

/** Cierra solo la sesión de este dispositivo. */
export const logout = async ({ sid, useId, ip }) => {
  if (!sid) return;
  await withTransaction(async (tx) => {
    const { count } = await revokeSessionByKey(tx, sid);
    if (count > 0) {
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.AUTH,
        recordId: useId,
        operation: AUDIT_OPERATIONS.LOGOUT,
        ctx: { ...anonymousContext(ip), useId: useId ?? null },
      });
    }
  });
};

/** Datos de la sesión para el cliente: usuario, perfil, tema y permisos efectivos. */
export const sessionInfo = async (user) => {
  const [profile, permissions] = await Promise.all([
    prisma.tbl_profiles.findUnique({ where: { pro_id: user.proId }, select: { pro_name: true } }),
    getEffectivePermissionIds(user),
  ]);
  return {
    user: {
      useId: user.useId,
      name: user.name,
      lastname: user.lastname,
      email: user.email,
      proId: user.proId,
      profileName: profile?.pro_name ?? null,
      mustChangePassword: Boolean(user.mustChangePassword),
    },
    themeMode: user.themeMode,
    permissions: [...permissions].sort((a, b) => a - b),
  };
};

/** Preferencia visual (DEC-029): no audita ni cambia la autoría (use_update_at se conserva). */
export const updateThemeMode = async ({ useId, themeMode }) => {
  await prisma.$executeRaw`UPDATE tbl_users SET use_theme_mode = ${themeMode}, use_update_at = use_update_at WHERE use_id = ${useId}`;
  return { message: "Tema actualizado." };
};

/**
 * Cambio de la propia contraseña, solo dando la actual (ADR-0001, decisión 12). Cierra las demás
 * sesiones; queda la del dispositivo que la cambió (DEC-002). bcrypt va fuera del bloqueo.
 */
export const updatePassword = async ({ currentPassword, newPassword, ctx, sid }) => {
  const { useId } = ctx;
  const user = await prisma.tbl_users.findUnique({ where: { use_id: useId }, select: { use_password: true } });
  if (!user || !(await bcrypt.compare(String(currentPassword), user.use_password))) {
    throw httpError(400, "La contraseña actual no es correcta.");
  }
  if (currentPassword === newPassword) {
    throw httpError(400, "La contraseña nueva debe ser distinta de la actual.");
  }
  const newHash = await bcrypt.hash(String(newPassword), BCRYPT_ROUNDS);

  await withLockedTransaction({ USUARIO: useId }, async (tx) => {
    const locked = await tx.tbl_users.findUnique({ where: { use_id: useId }, select: { use_password: true } });
    // Si otra petición cambió la contraseña entre la verificación y el bloqueo, no se pisa.
    if (!locked || locked.use_password !== user.use_password) {
      throw httpError(409, "La contraseña cambió mientras se procesaba. Intenta de nuevo.");
    }
    await tx.tbl_users.update({ where: { use_id: useId }, data: { use_password: newHash, use_must_change_password: false, use_update_by: useId } });
    await revokeSession(tx, useId, { exceptSid: sid });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.USER,
      recordId: useId,
      operation: AUDIT_OPERATIONS.PASSWORD_CHANGED,
      ctx,
      changes: [{ field: "use_password", oldValue: null, newValue: null }],
    });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.SESSION,
      recordId: useId,
      operation: AUDIT_OPERATIONS.SESSION_REVOKED,
      ctx,
      changes: [{ field: "motivo", oldValue: null, newValue: "Cambio de la propia contraseña" }],
    });
  });
  return { message: "Contraseña actualizada. Se cerraron tus otras sesiones." };
};
