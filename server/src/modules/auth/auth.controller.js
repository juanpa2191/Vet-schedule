import * as authService from "./auth.service.js";
import { auditContext } from "../../common/services/audit.service.js";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookieOptions,
  clearAccessCookieOptions,
  clearRefreshCookieOptions,
  findLiveSession,
  hashToken,
  refreshCookieOptions,
  signAccessToken,
  verifyAccessToken,
} from "../../common/services/session.service.js";
import { prisma } from "../../common/configs/prismaClient.js";
import { httpError } from "../../common/utils/httpError.utils.js";

const setSessionCookies = (res, { useId, sid, refreshToken }) => {
  res.cookie(ACCESS_COOKIE, signAccessToken({ useId, sid }), accessCookieOptions());
  if (refreshToken) res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
};

const clearSessionCookies = (res) => {
  res.clearCookie(ACCESS_COOKIE, clearAccessCookieOptions());
  res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions());
};

// Los tokens viajan solo en cookies httpOnly, nunca en el body (ENDPOINT_STANDARD, "Prohibido").
export const loginController = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const session = await authService.login({ email, password, ip: req.ip, userAgent: req.get("User-Agent") });
    setSessionCookies(res, session);
    return res.status(200).json({ message: "Sesión iniciada." });
  } catch (err) {
    return next(err);
  }
};

export const refreshController = async (req, res, next) => {
  try {
    const rotated = await authService.refresh({ refreshToken: req.cookies?.[REFRESH_COOKIE], ip: req.ip });
    const alive = rotated && (await findLiveSession({ sid: rotated.sid, useId: rotated.useId }));
    if (!alive) {
      clearSessionCookies(res);
      throw httpError(401, "La sesión venció. Vuelve a iniciar sesión.");
    }
    setSessionCookies(res, rotated);
    return res.status(200).json({ message: "Sesión renovada." });
  } catch (err) {
    return next(err);
  }
};

/** Ruta pública: identifica la sesión por el access (aunque esté vencido) o por el refresh. */
export const logoutController = async (req, res, next) => {
  try {
    let target = null;
    const access = req.cookies?.[ACCESS_COOKIE];
    if (access) {
      try {
        target = verifyAccessToken(access, { ignoreExpiration: true });
      } catch {
        target = null;
      }
    }
    if (!target && req.cookies?.[REFRESH_COOKIE]) {
      const session = await prisma.tbl_sessions.findUnique({
        where: { ses_refresh_hash: hashToken(req.cookies[REFRESH_COOKIE]) },
        select: { ses_key: true, use_id: true },
      });
      if (session) target = { sid: session.ses_key, useId: session.use_id };
    }
    await authService.logout({ sid: target?.sid, useId: target?.useId, ip: req.ip });
    clearSessionCookies(res);
    return res.status(200).json({ message: "Sesión cerrada." });
  } catch (err) {
    return next(err);
  }
};

export const verifyTokenController = async (req, res, next) => {
  try {
    return res.status(200).json(await authService.sessionInfo(req.user));
  } catch (err) {
    return next(err);
  }
};

export const updateThemeModeController = async (req, res, next) => {
  try {
    const result = await authService.updateThemeMode({ useId: req.user.useId, themeMode: req.body.themeMode });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
};

export const updatePasswordController = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const result = await authService.updatePassword({ currentPassword, newPassword, ctx: auditContext(req), sid: req.user.sid });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
};
