// verifyToken (ENDPOINT_STANDARD, paso 1; DEC-002): firma válida, sesión viva en tbl_sessions y
// usuario activo en una clínica activa. Llena req.user; el sujeto y el autor de toda operación salen de aquí (DEC-005).
import { ACCESS_COOKIE, findLiveSession, verifyAccessToken } from "../services/session.service.js";
import { runInClinicScope } from "../services/clinicScope.service.js";
import { httpError } from "../utils/httpError.utils.js";

const readToken = (req) => {
  if (req.cookies?.[ACCESS_COOKIE]) return req.cookies[ACCESS_COOKIE];
  // Alternativa para clientes que no son navegador (API_STANDARD).
  const auth = req.get("Authorization");
  return auth?.startsWith("Bearer ") ? auth.slice(7) : null;
};

export const verifyToken = async (req, _res, next) => {
  const token = readToken(req);
  if (!token) return next(httpError(401, "Sesión no iniciada."));

  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch {
    return next(httpError(401, "La sesión venció. Vuelve a iniciar sesión."));
  }

  try {
    const session = await findLiveSession(claims);
    if (!session) return next(httpError(401, "La sesión ya no es válida. Vuelve a iniciar sesión."));
    const user = session.tbl_users;
    req.user = {
      useId: user.use_id,
      // El perfil se lee de la BD en cada petición: un cambio de perfil aplica sin re-loguearse.
      proId: user.pro_id,
      // Alcance de datos (ADR-0005, decisión 2): la clínica sale de la sesión, nunca de la petición.
      cliId: user.cli_id,
      sid: session.ses_key,
      name: user.use_name,
      lastname: user.use_lastname,
      email: user.use_email,
      themeMode: user.use_theme_mode,
      // Contraseña temporal (ADR-0015): hasta cambiarla, requirePermission rechaza las rutas de negocio.
      mustChangePassword: Boolean(user.use_must_change_password),
    };
    // Alcance central (ADR-0015, decisión 2): el resto de la petición corre con la clínica de la sesión.
    return runInClinicScope(user.cli_id, () => next());
  } catch (err) {
    return next(err);
  }
};
