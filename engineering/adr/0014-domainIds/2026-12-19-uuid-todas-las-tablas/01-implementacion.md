# Reporte de implementación: UUID en todas las tablas de datos

```text
Ficha                 01 — UUID v7 en todas las tablas de datos (cambio único, sin desglose:
                      lo pidió Juan y el proyecto aún no tiene instalaciones)
Estado                COMPLETADA
Fecha                 2026-12-19
```

## Archivos

| Capa | Archivos |
| --- | --- |
| BD | `database/bdtemplate.sql` (claves y FK a `char(36)`), `database/migrations/0003_seed_admin_profile.sql` (id fijo del Administrador) |
| Prisma | `server/prisma/schema.prisma`, `server/prisma/seed.js` |
| Común | `common/utils/id.utils.js` (nuevo: `newId`, `isId`), `common/services/transaction.service.js` (`idType`), `common/utils/validation.utils.js` (`requiredId`, `saveId`, `optionalIdRule`, `isNewRecord`), `common/utils/pagination.utils.js` (`idFilter`), `common/services/session.service.js`, `common/services/audit.service.js`, `bootstrap/dbProvision.js` |
| Módulos | `auth/auth.service.js`, `security/users/*` y `security/profiles/*` (id al crear, validación, ruta crear/editar) |
| Cliente | `UserDialog.jsx`, `ProfileDialog.jsx` (formulario nuevo sin id) |
| Tests | `test/helpers/ids.js` (nuevo: `testId`), `test/common/utils/id.utils.test.js` y `idRules.test.js` (nuevos), ajustes de ids en 8 archivos de test |
| Docs | ADR-0014, DEC-044 (nueva), DEC-043, DEC-012, ADR-0004 (nota fechada), `DATABASE_STANDARD`, `CRUD_STANDARD`, `API_STANDARD`, `ENDPOINT_STANDARD`, `SYSTEM_INVARIANTS`, `REUSE_CATALOG`, `PROJECT_STATE`, `docs/plan-v1.md` |

## Verificación

| Qué | Resultado |
| --- | --- |
| `cd server && npm run lint` | Sin errores |
| `cd server && npm test` | 18 suites, 93 tests en verde |
| `cd client && npm run lint && npm test && npm run build` | Sin errores; 15 archivos, 54 tests; build correcto |
| BD desde cero (`node scripts/dbSetup.js`, MySQL 8.4 en Docker) | `bdtemplate.sql` + 3 migraciones + seed aplicados |
| Deriva de Prisma (`prisma migrate diff` BD ↔ `schema.prisma`) | Migración vacía: coinciden |

## Prueba en vivo (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| Login del administrador, `verify_token` | `useId` y `proId` en UUID; permisos enteros |
| Crear perfil con `Idempotency-Key` y reintentar con la misma clave | Mismo `proId` (UUID v7) |
| 4 envíos simultáneos con la misma clave | 1 solo perfil en la BD |
| Editar y consultar el perfil | Correcto; `updatedBy` en UUID |
| Consultar con id entero (`proId=5`) | 400 "El perfil es requerido." |
| Consultar con UUID inexistente | 404 "No se encontró el perfil." |
| Crear usuario, asignar permisos al perfil, listar filtrando por perfil | Correcto |
| Desactivar usuario e intentar login | 401 con el mensaje uniforme |
| Login del usuario nuevo y crear un perfil sin permiso | 403 |
| Refresh y logout | Correctos |
| Eliminar un perfil en uso | 409 con el motivo |
| Login con contraseña incorrecta | Fila en `tbl_login_attempts` con `lat_id` UUID |
| Bitácora, sesiones y migraciones registradas | `aud_id`, `ses_id` y `scm_id` en UUID v7, en orden de creación |

## Desvíos

- Sin desglose en fichas ni corrida del verificador funcional en `npm run qa`: el cambio lo hizo y lo probó la misma sesión. La prueba en vivo de arriba cubre los escenarios mínimos de [`AGENT_ORCHESTRATION`](../../../AGENT_ORCHESTRATION.md) salvo la pantalla en el navegador.
- `bdtemplate.sql` se editó en lugar de agregar una migración ([DEC-044](../../../decisiones/DEC-044-uuid-todas-las-tablas.md)).
