# Estándar de CRUD (catálogos y CRUD complejos)

Receta obligatoria para construir un CRUD de nivel 1 o 2 ([`MODULE_STANDARD`](MODULE_STANDARD.md)) de punta a punta.

**Módulo de referencia: `security/profiles`.** Ante cualquier duda de forma, se copia lo que hace él. Cuando el proyecto tenga un catálogo hecho con el patrón de maestro, se registra aquí como referencia de catálogos.

| Capa | Archivo de referencia |
| --- | --- |
| Rutas | `server/src/modules/security/profiles/profiles.routes.js` |
| Validación | `server/src/modules/security/profiles/profiles.validation.js` |
| Controller | `server/src/modules/security/profiles/profiles.controller.js` |
| Service | `server/src/modules/security/profiles/profiles.service.js` |
| Tests | `server/test/modules/security/profiles/` |
| API del cliente | `client/src/api/requests/profilesApi.js` |
| Página | `client/src/views/security/profiles/ProfilePage.jsx` |
| Diálogo | `client/src/views/security/profiles/components/ProfileDialog.jsx` |

**Catálogos ([DEC-020](../decisiones/DEC-020-patron-maestro-servidor.md)):** no se escriben a mano. Se declaran con `defineMaster` en `<módulo>.service.js` y se montan con `createMasterRouter` en `<módulo>.routes.js`. La fábrica cubre los pasos 4 y 5 (service, validación, controller y rutas) y la mayor parte del 6. Siguen siendo tuyos la BD (1), la página y los permisos (2), `LOCKABLE` (3), los tests de la config (6) y el cliente (7).

El esqueleto de código está en [`patterns/SIMPLE_CRUD.md`](../patterns/SIMPLE_CRUD.md). Lo propio de un CRUD complejo (hijos, bloqueo por uso), en [`patterns/COMPLEX_CRUD.md`](../patterns/COMPLEX_CRUD.md).

## Antes de empezar

1. Leer el ADR del módulo: unicidad, relaciones, qué impide eliminar, nivel de auditoría.
2. Llenar la spec con [`templates/CRUD_TEMPLATE.md`](../templates/CRUD_TEMPLATE.md).
3. Los selectores siguen [DEC-018](../decisiones/DEC-018-selector-catalogos.md), y la posición en `LOCK_ORDER`, [DEC-019](../decisiones/DEC-019-catalogos-orden-bloqueo.md).
4. Nombres: módulo en camelCase inglés, tabla `tbl_<plural>`, prefijo de tres letras libre ([DEC-017](../decisiones/DEC-017-areas-idioma-nombres.md), [DEC-010](../decisiones/DEC-010-nombres-tablas-columnas.md)). Los catálogos van en el área `admin/`.

## Orden de construcción

### 1. Base de datos

Migración `database/migrations/NNNN_create_<tabla>.sql` según [`DATABASE_STANDARD`](DATABASE_STANDARD.md):

- Prefijo de tres letras propio y verificado como libre.
- PK `<pre>_id char(36)` con un UUID v7 que pone el service al crear (`newId()`); nunca `AUTO_INCREMENT` ([ADR-0014](../adr/0014-domainIds.md), [DEC-044](../decisiones/DEC-044-uuid-todas-las-tablas.md)).
- Columnas del dominio, con `NOT NULL` donde el ADR las exige.
- `sta_id int NOT NULL DEFAULT 1` con FK a `tbl_status`.
- Las seis columnas de autoría con sus FK a `tbl_users`.
- `<pre>_idempotency_key char(36)` con `UNIQUE` y `<pre>_idempotency_hash char(64)`.
- Unicidad del dominio ("nombre único entre no eliminados"): se controla en el service **dentro de la transacción** y se respalda en la BD. Como la regla excluye los eliminados, un `UNIQUE` simple no sirve. El patrón es una columna generada que vale el campo mientras el registro no está eliminado y `NULL` cuando lo está, con `UNIQUE` sobre ella (MySQL admite varios `NULL` en un `UNIQUE`):

  ```sql
  `<pre>_name_active` varchar(100) GENERATED ALWAYS AS (IF(`sta_id` <> 3, `<pre>_name`, NULL)) VIRTUAL,
  UNIQUE INDEX `uq_<tabla>_name_active` (`<pre>_name_active`)
  ```

  La colación de la columna decide qué es igual (con `utf8mb4_0900_ai_ci`, "Cédula" y "cedula" son el mismo nombre). La columna generada nunca se escribe desde el código: se documenta con `///` en `schema.prisma`. Todo `UNIQUE` nuevo se declara en `<módulo>.uniques.js` con su mensaje, y el archivo se registra en `modules/main.uniques.js` ([DEC-036](../decisiones/DEC-036-mensajes-duplicado-unique.md)).
- Un catálogo lleva además `INDEX idx_<tabla>_status_<campo> (sta_id, <nombre>)`: el selector filtra y ordena desde él ([DEC-023](../decisiones/DEC-023-indices-catalogos.md)).

Aplicarla en la BD de desarrollo y correr `npx prisma db pull` en `server/`. Renombrar las relaciones de autoría a `created_by_user` / `updated_by_user` / `deleted_by_user` ([`DATABASE_STANDARD`](DATABASE_STANDARD.md), "Relación con Prisma").

### 2. Página y permisos

- Migración `NNNN_seed_<módulo>_pages_permissions.sql`: la fila en `tbl_pages` (con `pag_parent`, `pag_url` igual a la ruta del cliente, icono, orden y tipo) y los permisos en `tbl_permissions`, con los **siguientes ids libres**. Un id retirado no se reutiliza.
- Permisos mínimos: `view`, `create`, `edit`, `delete`. Un catálogo suma `changeStatus` ([DEC-020](../decisiones/DEC-020-patron-maestro-servidor.md)). Otros (`export`, `assign`), solo si el ADR los pide.
- `server/prisma/seed.js`: agregar la página y los permisos con `upsert`. Los de gestión van solo al perfil administrador; `view`, a todos los perfiles (decisión explícita por permiso).
- `server/src/common/constants/permissions.constants.js`: la entrada del módulo. El cliente la recibe sola por `get_catalog`.

### 3. Protocolo de bloqueo y auditoría

- Registrar la tabla en `LOCKABLE` de `server/src/common/services/transaction.service.js`; un catálogo va al final de `LOCK_ORDER` ([DEC-019](../decisiones/DEC-019-catalogos-orden-bloqueo.md)). La operación que asigna el catálogo a otro registro también lo bloquea, y verifica que esté activo (o que sea el que el registro ya tenía).
- Si [ADR-0002](../adr/0002-auditoria-trazabilidad.md) exige auditoría **funcional** para el módulo, agregar la entidad a `AUDIT_ENTITIES` y escribir con `writeAudit`. Los catálogos simples son auditoría **técnica**: solo columnas, sin bitácora.

### 4. Service

| Operación | Cómo | Reglas |
| --- | --- | --- |
| `pagination<X>` | `paginate(prisma.tbl_x, { where, select, orderBy }, { first, rows })` | `where` excluye eliminados. `orderBy` sale de `X_SORT_FIELDS` con un default. Filtros en `filtersWhere` ([DEC-022](../decisiones/DEC-022-filtros-listados.md)). Devuelve `{ ...page, results: page.results.map(toDto) }` con `updatedByName` |
| Crear | `runIdempotent({ target, key, ownerId, payload, execute })` → `withTransaction` | La clave se busca **antes** del control de duplicados. Autor en `<pre>_create_by` y `<pre>_update_by` |
| Editar | `withLockedTransaction({ ENTIDAD: id }, fn, { idempotent: true })` | Nada se lee antes del bloqueo. Duplicado excluyendo el propio id. Inexistente → 404 |
| Cambiar estado | `withLockedTransaction` con permiso propio | `save` no toca el estado |
| Eliminar | `withLockedTransaction({ ENTIDAD: id }, fn)` | Lógica: estado eliminado, `<pre>_delete_by`, `<pre>_delete_at`. Ya eliminado o inexistente → **404** ([DEC-006](../decisiones/DEC-006-columnas-autoria-eliminacion.md)). En uso → error que dice por qué |
| Lista para selects | `findMany` con `take: MAX_ROWS`, sin `paginate` ([DEC-018](../decisiones/DEC-018-selector-catalogos.md)) | Solo activos, más `includeId` si no está eliminado. Ruta con solo `verifyToken` |

Los errores se lanzan con `new Error(msg)` y `.statusCode`. El service no conoce `req`. Los estados se nombran con constantes, nunca con el número ([DEC-025](../decisiones/DEC-025-estados-clave-simbolica.md)).

### 5. Validación, controller, rutas

- `<módulo>.validation.js` con las reglas de `common/utils/validation.utils.js`: `paginationRules()`, `optionalText`, `requiredId`, `emailRule`, `moneyRule`, `percentRule`, `optionalDate`, `idempotencyKeyRule(isCreate)`. Todo campo de `body`, `query` y `params` tiene regla.
- Controller: saca el sujeto y el autor de `req.user`, arma `ctx = auditContext(req)`, lee la clave con `req.get(IDEMPOTENCY_HEADER)` y delega con `next(err)`.
- Rutas con el pipeline completo: `verifyToken → requirePermission → schema → validate → controller`. `save_<x>` resuelve create o edit con `requirePermission((req) => req.body.<x>Id > 0 ? edit : create)`.
- Montar en `server/src/modules/main.routes.js`.

### 6. Tests

En `server/test/modules/<área>/<módulo>/`, con mocks de Prisma y `transactionRawMocks()`. Mínimo:

- Controller: un autor o sujeto falsificado en el body se ignora.
- Service: crear; editar; duplicado; eliminar; eliminar ya eliminado → 404; eliminar en uso → bloqueado; reactivar limpia las columnas de eliminación; reintento idempotente devuelve lo creado.

### 7. Cliente

**Catálogos:** `api/requests/<módulo>Api.js` con `createMasterApi` y una página declarativa sobre `MasterPage` ([DEC-021](../decisiones/DEC-021-vista-maestro-cliente.md)). Lo que sigue aplica a los CRUD que no son catálogos.

- `client/src/api/requests/<módulo>Api.js` sobre `httpCliente`: `pagination<X>API`, `save<X>API(params, idempotencyKey)` con `idempotencyConfig(key)`, `delete<X>API`.
- Diálogo `components/<X>Dialog.jsx`: `forwardRef` + `useImperativeHandle` con `new<X>()` y `edit<X>(item)`; `BaseDialog`; `react-hook-form` + `GenericFormSection`; clave nueva con `newIdempotencyKey()` al abrir para crear y `null` al editar; `showSuccess` / `showError`.
- Página `<X>Page.jsx`: `MainCard`; `filterFields` (filtros en el encabezado de la tabla y `FilterButton` en el teléfono, [DEC-051](../decisiones/DEC-051-filtros-en-encabezado.md)); el papel de cada columna en el teléfono, con lo que respondió el usuario ([DEC-053](../decisiones/DEC-053-campos-visibles-en-movil.md)) y `StatusTabs` con conteo; `DataTable` paginado en el servidor; `StatusChip`; `LastModifiedCell`; acciones con `canDo(perId)` y `confirm` para eliminar; `showError` en todo `catch`.
- Ruta lazy en `client/src/routes/MainRoutes.jsx`, con el mismo path que `pag_url`.

Detalle de la anatomía en [`FRONTEND_STANDARD`](FRONTEND_STANDARD.md).

### 8. Verificar

Checklist de [`ENDPOINT_STANDARD`](ENDPOINT_STANDARD.md) completo, `npm test` y `npm run lint` en el servidor, `npm run lint` y `npm run build` en el cliente, y prueba en vivo: crear, editar, eliminar, doble clic al crear, usuario sin permiso (403) y eliminar algo en uso.

## Nombres

| Elemento | Formato | Ejemplo (perfiles) | Ejemplo (catálogo) |
| --- | --- | --- | --- |
| Tabla | `tbl_<plural en inglés, snake_case>` | `tbl_profiles` | `tbl_identity_documents` |
| Columnas | `<pre>_<nombre>` | `pro_name` | `idd_name` |
| Id en la API | `<pre>Id` en camelCase | `proId` | `iddId` |
| Carpeta del servidor | `modules/<área>/<módulo en camelCase>/` | `security/profiles/` | `admin/identityDocuments/` |
| Archivos del servidor | `<módulo>.<capa>.js` | `profiles.service.js` | `identityDocuments.service.js` |
| Rutas HTTP | `/api/<área>/<módulo>/<acción>_<entidad en snake_case>` | `/api/security/profiles/save_profile` | `/api/admin/identityDocuments/save_identity_document` |
| Archivo de API | `<módulo>Api.js` | `profilesApi.js` | `identityDocumentsApi.js` |
| Funciones de API | `<acción><X>API` | `saveProfileAPI` | `saveIdentityDocumentAPI` |
| Página y diálogo | `<X>Page.jsx`, `<X>Dialog.jsx` | `ProfilePage.jsx` | `IdentityDocumentPage.jsx` |
| Permisos | `PERMISSIONS.<área>.<módulo>.<acción>` | `PERMISSIONS.security.profiles.create` | `PERMISSIONS.admin.identityDocuments.create` |
| Constantes de orden | `<X>_SORT_FIELDS` | `PROFILE_SORT_FIELDS` | `IDENTITY_DOCUMENT_SORT_FIELDS` |
| Entidad de bloqueo | Mayúsculas, como las existentes | `PERFIL` | `TIPO_IDENTIFICACION` |

Tablas y código en inglés; lo que ve el usuario, en español ([DEC-017](../decisiones/DEC-017-areas-idioma-nombres.md)).
