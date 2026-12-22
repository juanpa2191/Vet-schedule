# Invariantes de seguridad

La historia de cada una está en [`../anti-patterns/SECURITY.md`](../anti-patterns/SECURITY.md). "Mecanismo" es el de la implementación de referencia; al adoptar, se verifica que exista en el proyecto y se ajusta el estado.

| ID | Invariante | Estado de referencia | Mecanismo | Fuente |
| --- | --- | --- | --- | --- |
| SEC-01 | El sujeto y el autor de toda operación salen de `req.user`, nunca de la petición | APLICADA | Controllers + tests de regresión de controllers (autor falsificado se ignora) | DEC-005 |
| SEC-02 | Toda ruta que no es pública a propósito exige `verifyToken`, y la sesión (`sid`) debe seguir viva en `tbl_sessions` con el usuario activo | APLICADA | `authjwt.middleware.js`, con test | DEC-002 |
| SEC-03 | Toda ruta que opera sobre datos ajenos, también de lectura, exige `requirePermission` | CONVENCIÓN | Checklist de `ENDPOINT_STANDARD`. Candidata a test que recorra todas las rutas | ADR-0003 |
| SEC-04 | El permiso efectivo se resuelve en cada petición desde la BD: (perfil ∪ concedidos) − negados | APLICADA | `effectivePermissions.service.js`, con test | ADR-0003, DEC-026 |
| SEC-05 | No existe ningún caso especial de código por id de usuario o de perfil | CONVENCIÓN | Revisión | ADR-0003 |
| SEC-06 | Nadie se elimina a sí mismo; la propia contraseña se cambia solo dando la actual | APLICADA | `users.service.js` (403) y `auth.service.js`, con test | ADR-0001, ADR-0003 |
| SEC-07 | Cambiar o restaurar la contraseña, desactivar o eliminar un usuario cierra todas sus sesiones (salvo, al cambiar la propia, la del dispositivo que la cambia) | APLICADA | `revokeSession` y `createSession({ revokeOthers })` en `session.service.js`, con test | DEC-002 |
| SEC-08 | Tokens, contraseñas y códigos nunca viajan en el body de una respuesta ni quedan en logs; en la bitácora quedan como `[oculto]` | APLICADA en la bitácora (`SENSITIVE_FIELDS`); CONVENCIÓN en respuestas y logs | `audit.service.js` | ADR-0001, ADR-0002 |
| SEC-09 | La recuperación de contraseña responde igual, en status, cuerpo y tiempo, exista o no la cuenta | APLICADA | `forgotPassword`: piso de tiempo + envío desacoplado, con test | ADR-0001 |
| SEC-10 | El servidor no arranca sin `JWT_SECRET` | APLICADA | `server.js` | ADR-0001 |
| SEC-11 | Un socket solo se une a salas después de verificar el JWT del handshake | APLICADA | `authenticateHandshake` en `socket.js` | DEC-011 |
| SEC-12 | La bitácora nunca se modifica ni se borra | CONVENCIÓN en el código; para APLICADA, el usuario de BD de la aplicación debe tener solo `INSERT`/`SELECT` sobre ella | Privilegios de BD | ADR-0002 |
| SEC-13 | El código de recuperación admite como máximo 5 intentos, contados antes de comparar | APLICADA | Incremento condicionado en `auth.service.js`, con test | DEC-004 |
| SEC-14 | Fuera del alcance del usuario (si el sistema tiene alcance), un registro responde 404, y ningún filtro del cliente amplía el alcance | APLICADA (alcance por clínica, 2026-12-22) | Extensión de Prisma que suma la clínica de la sesión y falla cerrado, filtros en `AND` (`filtersWhere`), guardián `clinicScope.guard.test.js` y suite `test/isolation/` con dos clínicas | SECURITY_STANDARD, regla 5; DEC-045 |
