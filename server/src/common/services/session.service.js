// Sesiones (ADR-0001, DEC-002): access JWT de vida corta con `sid` + refresh opaco rotado en cada
// uso, guardado solo como SHA-256 en tbl_sessions. Varias sesiones por usuario.
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { prisma } from "../configs/prismaClient.js";
import { ENV } from "../configs/env.config.js";
import { ACTIVE_STATUS } from "../constants/status.constants.js";
import { withTransaction } from "./transaction.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, anonymousContext, writeAudit } from "./audit.service.js";
import { newId } from "../utils/id.utils.js";

export const ACCESS_COOKIE = "token";
export const REFRESH_COOKIE = "refresh_token";
/** Gracia para peticiones paralelas que renuevan con el mismo refresh (DEC-002). */
export const REFRESH_GRACE_MS = 30_000;

export const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
const newRefreshToken = () => crypto.randomBytes(48).toString("base64url");

const baseCookie = () => ({ httpOnly: true, sameSite: "strict", secure: ENV.isProduction, path: "/" });

export const accessCookieOptions = () => ({ ...baseCookie(), maxAge: ENV.accessTtlMs });
export const refreshCookieOptions = () => ({ ...baseCookie(), path: "/api/auth", maxAge: ENV.refreshTtlMs });

/** Opciones para borrar cada cookie: las mismas, sin maxAge (en Express 4, maxAge pisa la expiración). */
export const clearAccessCookieOptions = () => baseCookie();
export const clearRefreshCookieOptions = () => ({ ...baseCookie(), path: "/api/auth" });

export const signAccessToken = ({ useId, sid }) =>
  jwt.sign({ sid }, ENV.jwtSecret, { subject: String(useId), expiresIn: Math.floor(ENV.accessTtlMs / 1000) });

/** `options.ignoreExpiration` solo para identificar la sesión al cerrarla (logout). */
export const verifyAccessToken = (token, options = {}) => {
  const payload = jwt.verify(token, ENV.jwtSecret, { algorithms: ["HS256"], ...options });
  return { useId: String(payload.sub), sid: payload.sid };
};

/** Crea una sesión nueva. Borra de paso las vencidas del usuario. Devuelve el refresh en claro (solo para la cookie). */
export const createSession = async (tx, { useId, ip, userAgent }) => {
  const sid = crypto.randomUUID();
  const refreshToken = newRefreshToken();
  await tx.tbl_sessions.deleteMany({ where: { use_id: useId, ses_expires_at: { lt: new Date() } } });
  await tx.tbl_sessions.create({
    data: {
      ses_id: newId(),
      ses_key: sid,
      use_id: useId,
      ses_refresh_hash: hashToken(refreshToken),
      ses_expires_at: new Date(Date.now() + ENV.refreshTtlMs),
      ses_ip: ip ?? null,
      ses_user_agent: userAgent ? String(userAgent).slice(0, 255) : null,
      ses_create_by: useId,
      ses_update_by: useId,
    },
  });
  return { sid, refreshToken };
};

/** Sesión viva + usuario activo en una clínica activa (lo que exige verifyToken en cada petición, ADR-0015). */
export const findLiveSession = ({ sid, useId }) =>
  prisma.tbl_sessions.findFirst({
    where: {
      ses_key: sid,
      use_id: useId,
      ses_expires_at: { gt: new Date() },
      tbl_users: { sta_id: ACTIVE_STATUS, tbl_clinics: { sta_id: ACTIVE_STATUS } },
    },
    select: {
      ses_key: true,
      tbl_users: {
        select: {
          use_id: true,
          use_name: true,
          use_lastname: true,
          use_email: true,
          pro_id: true,
          cli_id: true,
          use_theme_mode: true,
          use_must_change_password: true,
        },
      },
    },
  });

/**
 * Rota el refresh. Devuelve { useId, sid, refreshToken } (refreshToken null dentro de la gracia:
 * la otra petición paralela ya entregó el nuevo), o null si la sesión no sirve (→ 401).
 * Un refresh ya rotado fuera de la gracia se trata como robo: se revoca esa sesión.
 */
export const rotateRefreshToken = async (refreshToken, { ip }) => {
  if (!refreshToken) return null;
  const hash = hashToken(refreshToken);
  const now = new Date();

  const current = await prisma.tbl_sessions.findUnique({ where: { ses_refresh_hash: hash } });
  if (current) {
    if (current.ses_expires_at <= now) {
      await prisma.tbl_sessions.deleteMany({ where: { ses_id: current.ses_id } });
      return null;
    }
    const nextToken = newRefreshToken();
    // Sentencia condicionada atómica: si otra petición rotó primero, count = 0 y cae a la gracia.
    const { count } = await prisma.tbl_sessions.updateMany({
      where: { ses_id: current.ses_id, ses_refresh_hash: hash },
      data: { ses_refresh_hash: hashToken(nextToken), ses_previous_hash: hash, ses_rotated_at: now },
    });
    if (count === 1) return { useId: current.use_id, sid: current.ses_key, refreshToken: nextToken };
  }

  const rotated = await prisma.tbl_sessions.findFirst({ where: { ses_previous_hash: hash } });
  if (!rotated) return null;

  const withinGrace = rotated.ses_rotated_at && now - rotated.ses_rotated_at <= REFRESH_GRACE_MS && rotated.ses_expires_at > now;
  if (withinGrace) return { useId: rotated.use_id, sid: rotated.ses_key, refreshToken: null };

  await withTransaction(async (tx) => {
    await tx.tbl_sessions.deleteMany({ where: { ses_id: rotated.ses_id } });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.SESSION,
      recordId: rotated.use_id,
      operation: AUDIT_OPERATIONS.SESSION_REVOKED,
      ctx: anonymousContext(ip),
      changes: [{ field: "motivo", oldValue: null, newValue: "Refresh token reutilizado" }],
    });
  });
  return null;
};

/** Cierra solo esta sesión (logout). */
export const revokeSessionByKey = (client, sid) => client.tbl_sessions.deleteMany({ where: { ses_key: sid } });

/** Cierra todas las sesiones del usuario, salvo `exceptSid` (cambio de la propia contraseña). */
export const revokeSession = (tx, useId, { exceptSid } = {}) =>
  tx.tbl_sessions.deleteMany({ where: { use_id: useId, ...(exceptSid ? { ses_key: { not: exceptSid } } : {}) } });
