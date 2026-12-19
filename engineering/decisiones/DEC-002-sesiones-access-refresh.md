# DEC-002 — Sesiones: access 15 min + refresh 7 días rotado, varias por usuario

**Tipo:** Vigente · Base · **ADR:** [0001](../adr/0001-seguridad-autenticacion.md)

## Contexto

Un JWT largo en una cookie legible desde JavaScript, sin logout en el servidor ni forma de revocar una sesión.

## Decisión

- **Dos cookies httpOnly:** `token` (access JWT con `sid`, **15 min**) y `refresh_token` (opaco, **7 días**). En la BD solo el SHA-256 del refresh, en `tbl_sessions`.
- **Varias sesiones por usuario**, sin límite: cada login inserta su fila y borra las vencidas del usuario.
- **Refresh rotado en cada uso**, con 30 s de gracia para peticiones paralelas. Un refresh ya rotado fuera de la gracia se trata como robo: se revoca esa sesión y queda `SESION_REVOCADA` en la bitácora.
- **Cierran solo su sesión:** logout, sesión vencida al renovar, refresh reutilizado.
- **Cierran todas las sesiones del usuario** (`revokeSession`): restaurar la contraseña, cambiar la propia (queda solo la del dispositivo que la cambió), desactivar o eliminar al usuario, o que un administrador le cambie la contraseña.
- `verifyToken` y el handshake de Socket.IO exigen que la sesión siga viva y el usuario activo. Si cambian nombre o correo, se reemite el access con la misma `sid`.
- El cliente renueva la sesión ante un 401, una sola vez y con una sola renovación en vuelo, y reintenta la petición.
- Duración del refresh en `JWT_REFRESH_EXPIRES_IN` (`7d`, `12h`…); un valor inválido hace fallar el arranque.

## Descartado

- **Sesión única por usuario:** un segundo dispositivo cerraba el primero y el usuario perdía su trabajo.
- **Límite de sesiones** o **cerrar todas ante un refresh reutilizado:** interrumpen dispositivos legítimos.

## Qué implica

- Un flujo nuevo que invalide credenciales usa `revokeSession` (todas). Uno que cierre solo el dispositivo actual, `revokeSessionByKey` o `revokeSessionByRefreshToken`.
- Con varias sesiones, un login no autorizado no se nota: la mitigación es el bloqueo de login ([DEC-003](DEC-003-login-bloqueo-progresivo.md)) y, a futuro, MFA.

## Dónde

`common/services/session.service.js` · `common/middlewares/authjwt.middleware.js` · `modules/auth/` · `client/src/api/services/httpCliente.js`
