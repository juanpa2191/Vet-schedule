// requirePlatform (ADR-0015, decisión 4): el área platform solo responde a sesiones de la clínica
// Plataforma. Va después de verifyToken. Fuera de ella, 404: el área no existe para una clínica.
import { PLATFORM_CLINIC_ID } from "../constants/platform.constants.js";
import { httpError } from "../utils/httpError.utils.js";

export const requirePlatform = (req, _res, next) => {
  if (req.user?.cliId !== PLATFORM_CLINIC_ID) return next(httpError(404, "Ruta no encontrada."));
  return next();
};
