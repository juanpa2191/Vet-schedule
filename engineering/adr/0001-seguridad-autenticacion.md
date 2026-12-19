# ADR-0001: Seguridad y autenticación

## Estado

`Aceptado` como **base** de la plantilla. Abierto: MFA.

## Contexto

Una aplicación web interna con usuarios, perfiles y datos sensibles, servida por Express a un cliente React en el navegador. Las plantillas de administración heredadas suelen traer sesiones de larga duración en cookies legibles por JavaScript, contraseñas maestras, endpoints que revelan si una cuenta existe y recuperación de contraseña insegura (ver [`anti-patterns/SECURITY.md`](../anti-patterns/SECURITY.md)).

## Problema

Cómo autenticar, mantener y revocar sesiones, y recuperar el acceso, sin exponer tokens al JavaScript del navegador, sin permitir enumeración de cuentas y pudiendo cerrar una sesión al instante.

## Decisión

1. **JWT de vida corta respaldado por una sesión en BD.** El access token (15 min) lleva `sid`; cada petición verifica que la sesión siga viva en `tbl_sessions` y que el usuario esté activo. Revocar es inmediato.
2. **Refresh token opaco, rotado en cada uso y guardado solo como hash** (SHA-256), 7 días. 30 s de gracia para peticiones paralelas; reutilizar uno ya rotado fuera de la gracia revoca esa sesión y queda en la bitácora.
3. **Varias sesiones por usuario.** Un login nuevo no cierra las demás. El logout y un refresh reutilizado cierran solo la suya; cambiar o restaurar la contraseña, desactivar o eliminar al usuario cierran todas ([DEC-002](../decisiones/DEC-002-sesiones-access-refresh.md)).
4. **Tokens solo en cookies `httpOnly`, `secure` (producción) y `sameSite: Strict`.** `Authorization: Bearer` queda para clientes que no son navegador.
5. **La identidad del sujeto sale siempre de `req.user`**, nunca del body, query o params ([DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md)).
6. **Sin secretos ni contraseñas por defecto en el código.** Todo secreto viene del entorno; el arranque falla si falta uno obligatorio.
7. **Login y recuperación no revelan si una cuenta existe**, ni por contenido ni por tiempo.
8. **Recuperación con código de 6 dígitos** de CSPRNG, guardado como HMAC, uno vigente por usuario, 15 minutos, 5 intentos contados antes de comparar ([DEC-004](../decisiones/DEC-004-recuperacion-contrasena.md)).
9. **Login protegido en dos capas:** rate limit por IP en `/api/auth/*` y bloqueo progresivo por cuenta ([DEC-003](../decisiones/DEC-003-login-bloqueo-progresivo.md)).
10. **Toda entrada se valida por esquema** antes de la regla de negocio.
11. **Autenticación y autorización son capas separadas.** `verifyToken` dice quién eres; `requirePermission` ([ADR-0003](0003-autorizacion-permisos.md)) dice si puedes. Una ruta con solo `verifyToken` opera únicamente sobre recursos propios o catálogos no sensibles.
12. **La propia contraseña se cambia solo dando la actual**, por su propio flujo; el de edición de usuarios no la cambia para uno mismo.
13. **Eventos de seguridad auditados** en la bitácora común ([DEC-008](../decisiones/DEC-008-eventos-seguridad.md)).

## Justificación

- La sesión en BD da revocación inmediata, que un JWT puro no tiene; el access token corto limita el daño de un token robado; la rotación del refresh detecta su reutilización.
- Las cookies `httpOnly` sacan el token del alcance de un XSS.
- La respuesta uniforme cierra la enumeración de cuentas, que es el primer paso de un ataque de credenciales.

## Alternativas consideradas

### JWT largo sin estado

Sin revocación hasta que vence. Descartado.

### Sesión de servidor clásica (cookie de sesión + almacén)

Válida, pero el proyecto ya usa JWT para el handshake de Socket.IO; la combinación JWT corto + sesión en BD da lo mismo sin otro almacén.

### Proveedor de identidad externo (OIDC)

Resolvería MFA y SSO. Queda como alternativa cuando el proyecto lo pida.

## Consecuencias

### Positivas

- Cierre de sesión forzado y efectivo; detección de robo del refresh.
- Ningún secreto en el código ni en respuestas.

### Negativas

- Una consulta a `tbl_sessions` por petición.
- Con varias sesiones, un login no autorizado no cierra la sesión legítima: la mitigación queda en el bloqueo progresivo y, a futuro, MFA.

## Riesgos

- Un valor largo de `JWT_EXPIRES_IN` anula buena parte del beneficio del refresh.
- Un flujo nuevo que invalide credenciales y no revoque las sesiones.

## Impacto técnico

### Frontend

`httpCliente` renueva la sesión una vez ante un 401 y reintenta; `AuthContext` verifica la sesión al montar; `SocketProvider` renueva ante un handshake rechazado.

### Backend

`authjwt.middleware.js`, `session.service.js`, `auth.service.js`, `rateLimit.middleware.js`, `resetCode.utils.js`.

### Base de datos

`tbl_sessions`, `tbl_login_attempts`, `tbl_password_resets`.

### Infraestructura

Variables `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`. HTTPS obligatorio en producción.

## ADR relacionados

[ADR-0002](0002-auditoria-trazabilidad.md), [ADR-0003](0003-autorizacion-permisos.md).
