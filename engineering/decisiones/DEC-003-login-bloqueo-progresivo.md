# DEC-003 — Login con bloqueo progresivo por cuenta y respuesta uniforme

**Tipo:** Vigente · Base · **ADR:** [0001](../adr/0001-seguridad-autenticacion.md)

## Contexto

Sin límite de intentos por cuenta, y con respuestas distintas según existiera el usuario (enumeración).

## Decisión

- **Bloqueo por cuenta** en `tbl_login_attempts`: cada 5 fallos consecutivos, bloqueo de 15 min, y cada bloqueo siguiente el doble, con tope de 24 h.
- Complementa el límite por IP (`authRateLimit`: 10 fallos cada 15 min en `/api/auth/*`), que se esquiva cambiando de IP. La renovación sin cookie (abrir la app sin sesión) no cuenta como fallo (2026-12-22, `isAnonymousRefresh`); una renovación con cookie que falla, sí.
- Durante el bloqueo **ni la contraseña correcta entra**, y los reintentos no alargan el bloqueo.
- **Mismo mensaje y mismo tiempo** para usuario inexistente, contraseña incorrecta y cuenta bloqueada; si el usuario no existe, se compara igual contra un hash de relleno.
- Un login exitoso o restaurar la contraseña reinician el contador.

## Descartado

- **Bloqueo fijo:** el progresivo frena la fuerza bruta sin castigar demasiado un error humano.

## Dónde

`modules/auth/auth.service.js` (`login`, `registerFailedLogin`, `lockDurationFor`) · `common/middlewares/rateLimit.middleware.js`
