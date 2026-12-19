# DEC-008 — Qué eventos de seguridad se registran y cuáles no

**Tipo:** Vigente · Base · **ADR:** [0001](../adr/0001-seguridad-autenticacion.md), [0002](../adr/0002-auditoria-trazabilidad.md)

## Decisión

Se registran en la bitácora común:

| Evento | Operación | Autor |
| --- | --- | --- |
| Inicio de sesión | `LOGIN` | El usuario |
| Login fallido, con motivo | `LOGIN_FALLIDO` | Anónimo (el afectado en `aud_record_id`) |
| Bloqueo por intentos | `CUENTA_BLOQUEADA`, en la misma operación que el fallo | Anónimo |
| Logout | `LOGOUT` | El dueño de la sesión |
| Robo de refresh detectado | `SESION_REVOCADA` | Anónimo |
| Sesiones cerradas a la fuerza (desactivar, eliminar, cambiar o restaurar contraseña) | `SESION_REVOCADA`, con motivo | Administrador o el propio usuario |
| Cambio de la propia contraseña | `CONTRASENA_CAMBIADA` | El usuario |
| Solicitud de recuperación (solo si la cuenta existe) | `RECUPERACION_SOLICITADA` | Anónimo |
| Código incorrecto o agotado | `CODIGO_RECUPERACION_FALLIDO` | Anónimo |
| Contraseña restaurada | `CONTRASENA_RESTAURADA` | El propio usuario |
| Permiso asignado o revocado | `ASIGNAR` / `REVOCAR`, una fila por permiso | Administrador |

## No se registra, a propósito

- La renovación del token cada 15 minutos y las sesiones que vencen solas: rutina.
- Los 403 por falta de permiso: pueden ser muchos. Se agrega si se quiere detectar a alguien probando endpoints.
- Nunca lo tecleado como usuario o contraseña en un login fallido.

## Dónde

`modules/auth/auth.service.js` · `common/services/session.service.js` · `modules/security/permissions/permissions.service.js`
