# DEC-044 — UUID v7 como clave de todas las tablas de datos

**Fecha:** 2026-12-19 · **Tipo:** Obligatoria · **ADR:** [0014](../adr/0014-domainIds.md)

## Contexto

Juan decidió el 2026-12-19 que todas las tablas con identificadores usen UUID, también las tablas base de la plantilla (usuarios, perfiles, sesiones, bitácora). El proyecto todavía no tiene ninguna instalación: no hay datos que migrar.

## Decisión

- **Clave `<pre>_id char(36) NOT NULL`** con un UUID versión 7, en toda tabla de datos: `tbl_users`, `tbl_profiles`, `tbl_sessions`, `tbl_login_attempts`, `tbl_audit_log`, `tbl_schema_migrations` y todas las del dominio. Toda FK hacia ellas, incluidas las seis columnas de autoría, es `char(36)`.
- **El servidor genera el id** con `newId()` (`common/utils/id.utils.js`, sin dependencia): todo `create` de una tabla de datos pasa `<pre>_id: newId()`. Ordenado por tiempo, con contador dentro del milisegundo.
- **Catálogos versionados con el código** (`tbl_status`, `tbl_pages`, `tbl_permissions`) **conservan ids enteros fijos**: el código los usa como constantes (`STATUS`, `PERMISSIONS`) y no se generan.
- **El perfil Administrador** tiene un id fijo, `00000000-0000-7000-8000-000000000001`, sembrado por `0003_seed_admin_profile.sql` y por `seed.js` (`ADMIN_PROFILE_ID`).
- **`bdtemplate.sql` se reescribió una sola vez**, antes de la primera instalación del proyecto (su propio encabezado lo permite: "no se edita después de la primera instalación"). Desde la primera instalación, la regla 1 de [`DATABASE_STANDARD`](../standards/DATABASE_STANDARD.md) vuelve a valer sin excepción.
- **Código común:** `LOCKABLE` declara `idType` por entidad (`withLockedTransaction` valida y ordena los UUID como texto); `requiredId`, `saveId` y `optionalIdRule` validan UUID; "crear" es id ausente (`isNewRecord`); `idFilter` acepta UUID y enteros; el `sub` del token es el UUID del usuario.

## Descartado

- **Migración que convierte las claves enteras:** no hay datos; reescribir el esquema base es más simple y deja una sola definición.
- **UUID en los catálogos de código:** las constantes de permisos y estados quedarían ilegibles sin ganancia.
- **`BINARY(16)`, UUID v4 y `UUID()` de MySQL:** ver [ADR-0014](../adr/0014-domainIds.md).

## Qué implica

- Tabla nueva: clave `char(36)`, sin `AUTO_INCREMENT`, y `newId()` en su `create`.
- En la API los ids de tablas de datos son texto; un formulario nuevo no envía id.
- Los tests usan `testId(n)` (`test/helpers/ids.js`) para ids con forma de UUID.

## Dónde

`database/bdtemplate.sql`, `database/migrations/0003_seed_admin_profile.sql`, `server/prisma/schema.prisma`, `server/prisma/seed.js`, `server/src/common/utils/id.utils.js`, `server/src/common/services/transaction.service.js`, `server/src/common/utils/validation.utils.js`, `server/src/common/utils/pagination.utils.js`, `server/src/common/services/session.service.js`, `server/src/common/services/audit.service.js`, `server/src/bootstrap/dbProvision.js`.
