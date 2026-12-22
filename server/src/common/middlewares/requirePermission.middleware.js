// requirePermission (ADR-0003, ENDPOINT_STANDARD paso 2). Va justo después de verifyToken.
// Acepta un per_id fijo, una lista (cualquiera de ellos) o una función (req) => per_id | [per_id]
// para un endpoint que crea o edita según el body. Sin permiso explícito, se deniega.
import { hasEffectivePermission } from "../services/effectivePermissions.service.js";
import { httpError } from "../utils/httpError.utils.js";

export const MUST_CHANGE_PASSWORD = "Debes cambiar tu contraseña temporal antes de continuar.";

export const requirePermission = (permission) => async (req, _res, next) => {
  try {
    if (!req.user) return next(httpError(401, "Sesión no iniciada."));
    // Contraseña temporal (ADR-0015, decisión 4): ninguna ruta de negocio hasta cambiarla.
    if (req.user.mustChangePassword) return next(httpError(403, MUST_CHANGE_PASSWORD));
    const resolved = typeof permission === "function" ? permission(req) : permission;
    const allowed = await hasEffectivePermission(req.user, resolved);
    if (!allowed) return next(httpError(403, "No tienes permiso para realizar esta acción."));
    return next();
  } catch (err) {
    return next(err);
  }
};
