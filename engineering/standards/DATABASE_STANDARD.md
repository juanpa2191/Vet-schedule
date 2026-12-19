# Estándar de base de datos

MySQL 8, accedida solo por Prisma ([DEC-001](../decisiones/DEC-001-prisma-acceso-unico.md)). Este archivo es el estándar completo de esquema y migraciones; `database/migrations/README.md` en el proyecto enlaza aquí y lista lo propio (invariantes declaradas en el esquema, comandos de verificación).

## Reglas

1. **`bdtemplate.sql` está congelado.** Es el schema base (`CREATE TABLE`/`ALTER TABLE`, sin datos). Todo cambio va en una migración nueva `database/migrations/NNNN_descripcion.sql`.
2. **Esquema por introspección.** Después de aplicar una migración, `npx prisma db pull` en `server/`. No se usa `prisma migrate`, `migrate dev`, `migrate reset` ni `db push` (los tres últimos pueden borrar datos).
3. **Prefijo único de tres letras por tabla**, verificado como libre antes de crearla. Todas las columnas lo llevan ([DEC-010](../decisiones/DEC-010-nombres-tablas-columnas.md)).
4. **Seis columnas de autoría** en toda tabla de negocio, con FK a `tbl_users.use_id`: `<pre>_create_by/_at`, `<pre>_update_by/_at`, `<pre>_delete_by/_at`. Sufijo `_at`, nunca `_created_at` ([DEC-006](../decisiones/DEC-006-columnas-autoria-eliminacion.md)).
5. **Eliminación lógica** con `sta_id` (FK a `tbl_status`: activo, inactivo, eliminado; nombrados por clave, [DEC-025](../decisiones/DEC-025-estados-clave-simbolica.md)). Sin borrado físico de registros de negocio.
6. **Idempotencia**: `<pre>_idempotency_key char(36)` con `UNIQUE` y `<pre>_idempotency_hash char(64)` en toda tabla que reciba creaciones desde un endpoint, y en las tablas de historial de estado ([DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)).
7. **Raíz de agregado → `LOCKABLE`** en `transaction.service.js`, en su posición de `LOCK_ORDER` ([ADR-0004](../adr/0004-integridad-transaccional.md)).
8. **UTC.** La conexión de Prisma fija la sesión en `+00:00` ([DEC-009](../decisiones/DEC-009-zona-horaria-utc.md)). No usar `SYSTEM`.
9. **Integridad en la BD**, no solo en el código: FK para toda relación real, `UNIQUE` para toda unicidad del dominio, `CHECK` para rangos, dominios cerrados e implicaciones ("aprobada ⇔ tiene fecha de aprobación"). Si una relación no tiene FK real, no se inventa en `schema.prisma`: se resuelve con una segunda consulta y un `Map`.
10. **FK compuestas** cuando un hijo debe pertenecer al mismo padre que otra referencia suya (por ejemplo, `(padre_id, hijo_id)` → `UNIQUE (padre_id, id)` del hijo): la BD garantiza que no se cruzan agregados.
11. **Relaciones N:M** con tabla puente, nunca con CSV en una columna.
12. **Dinero** con `DECIMAL(18,2)`; porcentajes `DECIMAL(5,2)`; razones `DECIMAL(9,6)`. Nunca `FLOAT` o `DOUBLE` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)).
13. **Catálogos de semilla** (páginas, permisos, estados): migración SQL para una instalación nueva **y** `upsert` idempotente en `server/prisma/seed.js` para reparar una BD existente. Los `per_id` y `pag_id` no se renumeran ni se reutilizan.
14. **Una sola colación: `utf8mb4` / `utf8mb4_0900_ai_ci`.** Una tabla nueva la declara explícitamente (`) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;`), y sus columnas no declaran otra. Comparar texto con colaciones distintas hace fallar el JOIN o le impide usar el índice.
15. **`UNIQUE` → mensaje**: todo índice `UNIQUE` nuevo se declara en `uniqueConstraints.constants.js` ([DEC-036](../decisiones/DEC-036-mensajes-duplicado-unique.md)).
16. **La bitácora es de solo escritura**: ningún `UPDATE`/`DELETE` ni disparador sobre `tbl_audit_log`; el usuario de BD de la aplicación, idealmente, solo con `INSERT`/`SELECT` sobre ella.
17. **Claves UUID** ([ADR-0014](../adr/0014-domainIds.md), [DEC-044](../decisiones/DEC-044-uuid-todas-las-tablas.md)): toda tabla de datos tiene `<pre>_id char(36) NOT NULL` como clave primaria, con un UUID versión 7 que genera el servidor (`newId()` en el `create`), y las FK hacia ella son `char(36)`. Nunca `AUTO_INCREMENT`. Los catálogos versionados con el código (`tbl_status`, `tbl_pages`, `tbl_permissions`) conservan ids enteros fijos.

## Migraciones

- Nombre: `NNNN_descripcion_corta.sql`, número siguiente al más alto, sin reusar ni reordenar.
- **Un archivo = un cambio lógico** (una tabla, una columna, una semilla).
- **Encabezado obligatorio**: qué hace, de qué migración depende y qué asume de los datos existentes.
- Una migración ya aplicada no se edita: se corrige con otra.
- Se aplica a mano en la BD de desarrollo (`mysql < …`) además de versionarla.
- Provisionar desde cero: `bdtemplate.sql` y después todas las migraciones en orden numérico. El CI lo comprueba en cada cambio ([DEC-035](../decisiones/DEC-035-ci-migraciones-prisma.md)).
- **Agregar una columna:** migración, aplicarla, `db pull` y `prisma generate`, en el mismo commit que el código.
- **Eliminar una columna:** primero el código que ya no la usa; en otro despliegue, la migración con `DROP COLUMN` y `db pull`.
- Si la migración debe ir **antes** del código que la usa (o junto con él, o una sola vez), se dice en su encabezado y se anota en la deuda, sección "Despliegue".

## Plantilla de columnas de auditoría

```sql
`<pre>_create_by` char(36) DEFAULT NULL,
`<pre>_create_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
`<pre>_update_by` char(36) DEFAULT NULL,
`<pre>_update_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
`<pre>_delete_by` char(36) DEFAULT NULL,
`<pre>_delete_at` timestamp NULL DEFAULT NULL,
`<pre>_idempotency_key` char(36) DEFAULT NULL,
`<pre>_idempotency_hash` char(64) DEFAULT NULL,
UNIQUE INDEX `uq_<tabla>_idempotency_key` (`<pre>_idempotency_key`),
CONSTRAINT `tbl_<tabla>_create_by` FOREIGN KEY (`<pre>_create_by`) REFERENCES `tbl_users` (`use_id`),
CONSTRAINT `tbl_<tabla>_update_by` FOREIGN KEY (`<pre>_update_by`) REFERENCES `tbl_users` (`use_id`),
CONSTRAINT `tbl_<tabla>_delete_by` FOREIGN KEY (`<pre>_delete_by`) REFERENCES `tbl_users` (`use_id`)
```

Un `UPDATE` que no debe contar como modificación del registro (una preferencia visual) asigna `<pre>_update_at = <pre>_update_at` para evitar el `ON UPDATE`.

## Tablas exentas

- Catálogos versionados con el código (`tbl_status`, `tbl_pages`, `tbl_permissions`): sin auditoría de fila.
- Tablas de unión que expresan una decisión (asignar X a Y): sin columnas de autoría; cada asignación o revocación va a la bitácora (`ASIGNAR` / `REVOCAR`).
- Registros transitorios (sesiones, códigos de recuperación, intentos de login): se borran físicamente; llevan solo las cuatro columnas de creación y actualización, con `*_by` en `NULL` cuando la acción es sin sesión.

## Criterio de indexación

1. **Un índice existe por una consulta del código**, verificada con `EXPLAIN` en la BD de desarrollo. No se agregan índices "por si acaso". La excepción son los que exige una restricción: clave primaria, `UNIQUE` y FK.
2. **Toda FK tiene índice.** InnoDB lo crea si la migración no lo declara. Ese índice implícito se acepta para columnas que ninguna consulta usa (autoría, estado). Cuando una consulta filtra por la FK, la migración declara el índice que esa consulta necesita, con nombre propio (lo habitual: un compuesto que empieza por la FK).
3. **Hijos de un agregado:** índice que empiece por la FK al padre. Si ya hay un `UNIQUE (padre, …)`, ese lo sirve.
4. **Historiales** (estado, versiones, bitácora): `(padre, fecha)`, para leer el historial ya ordenado.
5. **Catálogos y selectores:** `idx_<tabla>_status_<campo>` sobre `(sta_id, <nombre>)` ([DEC-023](../decisiones/DEC-023-indices-catalogos.md)).
6. **Unicidad entre no eliminados:** `UNIQUE` sobre una columna generada `<campo>_active`, `NULL` cuando el registro está eliminado.
7. **No se indexa la búsqueda libre** (`LIKE '%texto%'`): un B-tree no la resuelve.
8. **Columnas de baja cardinalidad** (estado del ciclo de vida, banderas) solo llevan índice si una consulta frecuente filtra por ellas con igualdad.
9. **El orden de un listado paginado** puede resolverse con `filesort` mientras el tope de página y el volumen por filtro sean chicos. Se revisa cuando una tabla pase de decenas de miles de filas.
10. **Nombres:** `idx_<tabla>_<propósito>` e `uq_<tabla>_<propósito>`.
11. **Retirar un índice** exige datos de uso de producción (`sys.schema_unused_indexes` tras un ciclo representativo) y comprobar que no sostiene una FK ni una unicidad.
12. **Rendimiento con volumen:** antes de agregar índices o precálculo para una pantalla pesada, se mide con un volumen de prueba acordado (seed de volumen contra una BD aparte) y se registra la medición en la ficha DEC.

## Relación con Prisma

`schema.prisma` se genera por introspección. Las FK de autoría crean varias relaciones entre el mismo par de modelos y `db pull` genera nombres ilegibles: se renombran a mano después de cada `db pull` — campo `created_by_user` / `updated_by_user` / `deleted_by_user`, inversa `<tabla>_created` / `_updated` / `_deleted` en `tbl_users`, relación `<Modelo>CreatedBy` / `UpdatedBy` / `DeletedBy`.

## Invariantes declaradas en el esquema

Cada restricción que garantiza una invariante del dominio (`UNIQUE`, `CHECK`, FK compuesta) se lista en `database/migrations/README.md` con su ID y la migración que la crea. Un script de verificación (`npm run db:check-invariants`) intenta violar cada una en transacciones que se revierten y exige que la rechace **su** restricción; se corre después de cada migración que toque esas tablas.
