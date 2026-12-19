# Estándar del backend

Express 4 en ESM, Prisma 7. Inventario y comandos en [`STACK.md`](../STACK.md). El estándar obligatorio de endpoints y services es [`ENDPOINT_STANDARD.md`](ENDPOINT_STANDARD.md): este archivo no lo repite.

## Capas

| Capa | Hace | No hace |
| --- | --- | --- |
| `*.routes.js` | Conecta verbo y URL con el pipeline completo | Lógica |
| `*.validation.js` | Reglas de `express-validator` para cada campo de entrada | Consultas a la BD |
| `*.controller.js` | Lee `req`, toma sujeto y autor de `req.user`, arma `auditContext(req)`, llama al service, responde; errores con `next(err)` | Reglas de negocio, acceso a datos, respuestas de error propias |
| `*.service.js` | Reglas de negocio, transacciones, acceso a datos, auditoría | Leer `req`; emitir sockets o enviar correos dentro de la transacción |
| `<módulo>Terms.js` | Reglas puras: transiciones, cálculos, composición | Importar Prisma |
| `common/` | Todo lo que comparten dos o más módulos | Lógica de un solo módulo |

## Nombres de archivo

camelCase con el sufijo de su capa (`users.service.js`, `money.utils.js`), y el import con esas mismas mayúsculas: Node en Linux las distingue ([DEC-031](../decisiones/DEC-031-mayusculas-nombres-archivo.md)).

## Dónde va cada cosa

| Necesito… | Uso |
| --- | --- |
| Acceso a datos | `prisma` de `common/configs/prismaClient.js`; dentro de una transacción, **solo** el `tx` |
| Transacción | `withTransaction` / `withLockedTransaction` de `common/services/transaction.service.js` |
| Listado | `paginate` de `common/utils/pagination.utils.js` + `<X>_SORT_FIELDS` + `filtersWhere` |
| Idempotencia | `runIdempotent` de `common/services/idempotency.service.js` |
| Bitácora | `writeAudit(tx, …)` de `common/services/audit.service.js` |
| Permiso efectivo | `hasEffectivePermission` / `getEffectivePermissionIds`, nunca leer `tbl_user_permissions` solo |
| Nombre del autor | `USER_NAME_SELECT` + `userFullName` de `common/utils/user.utils.js` |
| Importes | `money.utils.js` (`toMoney`, `percentOf`, `sumMoney`, `moneyText`) |
| Reglas de validación comunes | `common/utils/validation.utils.js` |
| Clasificar un error de BD | `common/utils/dbErrors.utils.js` |
| Estados de visibilidad | `common/constants/status.constants.js`, nunca el número |
| Catálogo declarativo | `defineMaster` + `createMasterRouter` |
| Reporte Excel/PDF | `findExportRows` + `renderExport` de `common/services/export.service.js` |
| Socket dirigido | `getIO().to(\`user:${useId}\`)` después del commit |
| Correo | `sendEmail` de `common/services/mailerService.js`, después del commit |
| Tarea programada | `server/src/cron/index.js` (lista `cronJobs`) + `cron/jobs/` |

## Estilo

- JavaScript ESM con ESLint y las reglas recomendadas (`npm run lint`, [DEC-032](../decisiones/DEC-032-linter-servidor.md)); algo que se descarta a propósito lleva `_` delante o va en `...resto`. Se replica el estilo del módulo de referencia: `async`/`await`, errores con `new Error(msg)` + `.statusCode`, objetos de configuración en `UPPER_SNAKE_CASE`.
- Comentarios que explican el **porqué** de una decisión no obvia, con referencia al ADR o DEC. No se comenta lo que el código ya dice. Los pendientes no van como `TODO` en el código: van a la deuda.
- Carpetas vestigiales de la plantilla de origen no reciben código nuevo; se listan en `server/CLAUDE.md` para que nadie las tome por activas.
