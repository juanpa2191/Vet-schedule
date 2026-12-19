# ADR-0014: Identificadores UUID en todas las tablas de datos

## Estado

`Aceptado` el 2026-12-19: Juan decidió que todas las tablas con identificadores usan UUID, también las tablas base de la plantilla. Implementado ([DEC-044](../decisiones/DEC-044-uuid-todas-las-tablas.md)).

## Fecha

2026-12-19

## Contexto

El documento de alcance de la v1 usaba ids UUID. La primera versión de [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md) los había pasado a enteros para seguir a la plantilla; Juan pidió volver a UUID ("Cambia id por uuid", 2026-12-19) y después extenderlo a todas las tablas ("Todas las tablas con los identificadores van a cambiar a UUID", 2026-12-19).

## Problema

1. Qué tipo de UUID y cómo se guarda en MySQL sin dañar el índice principal.
2. Quién lo genera.
3. Qué partes de la plantilla asumen ids enteros y cómo se adaptan.

## Estado actual

**CONFIRMADO** en el código de la plantilla, antes de este cambio:

- Todas las tablas base usan `int AUTO_INCREMENT` (`tbl_users.use_id`, `tbl_profiles.pro_id`, sesiones, permisos, bitácora…), y toda columna de autoría (`<pre>_create_by` y demás) es `int` con FK a `tbl_users.use_id`.
- `withLockedTransaction` convierte los ids a `Number`, rechaza los que no son enteros positivos y los ordena de forma numérica (`common/services/transaction.service.js`).
- Los validadores compartidos de ids (`common/utils/validation.utils.js`) exigen enteros, y "crear" se reconoce por id `0` o ausente.
- La plantilla ya guarda UUID como `char(36)` en `<pre>_idempotency_key` y `aud_operation_id`; `aud_record_id` es `varchar(50)` y admite un UUID.
- `pag_id` y `per_id` son ids fijos de catálogo que el código usa como constantes.

## Decisión

1. **Toda tabla de datos usa UUID como clave primaria:** las base de la plantilla (`tbl_users`, `tbl_profiles`, `tbl_sessions`, `tbl_login_attempts`, `tbl_audit_log`, `tbl_schema_migrations`) y todas las del dominio ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)). Columna `<pre>_id char(36) NOT NULL`, con el mismo prefijo de siempre. Toda FK hacia ellas, incluidas las seis columnas de autoría, es `char(36)`.
2. **UUID versión 7** (ordenado por tiempo), generado **en el servidor** por una utilidad propia `newId()` en `server/src/common/utils/id.utils.js`, sin dependencia nueva. Al ser ordenado, los registros nuevos se insertan al final del índice como con un autoincremental.
3. **`char(36)` en `utf8mb4`**, como las columnas UUID que ya tiene la plantilla, y sin declarar otra colación en la columna ([`DATABASE_STANDARD`](../standards/DATABASE_STANDARD.md), regla 14).
4. **En la API el id es texto** (`"petId": "01940f3e-…"`), validado con formato UUID. "Crear" se reconoce por id **ausente** (ya no por `0`).
5. **Los catálogos versionados con el código conservan ids enteros fijos:** `tbl_status` (`sta_id`), `tbl_pages` (`pag_id`) y `tbl_permissions` (`per_id`). No son datos que se crean: son constantes del código (`STATUS`, `PERMISSIONS`) que la semilla repite. Es la única excepción y Juan puede pedir que también cambien.
   El perfil Administrador, que el código necesita conocer, tiene el id fijo `00000000-0000-7000-8000-000000000001`.
6. **Los números que ve la gente no cambian:** número de historia de la mascota, número de fórmula. El UUID no se muestra en pantalla.
7. **Ajustes al código común** (hechos el 2026-12-19):
   - `withLockedTransaction`: cada entidad de `LOCKABLE` declara su tipo de id (`idType: "int" | "uuid"`); los UUID se validan por formato y se ordenan como texto (en la versión 7, el orden del texto es el orden de creación).
   - `validation.utils.js`: `requiredId`, `saveId` y `optionalIdRule` validan UUID; `idArrayRule` queda para listas de `per_id`.
   - `pagination.utils.js`: `idFilter` acepta UUID y enteros.
   - `session.service.js`: el `sub` del token es el UUID del usuario. `audit.service.js`, `auth.service.js`, los services de usuarios y perfiles, `seed.js` y `dbProvision.js` ponen `newId()` en cada fila nueva.
   - **`bdtemplate.sql` se reescribió** en vez de agregar una migración, porque el proyecto no tiene ninguna instalación ([DEC-044](../decisiones/DEC-044-uuid-todas-las-tablas.md)).
   - `newId()` con sus tests y su fila en [`REUSE_CATALOG`](../REUSE_CATALOG.md).

## Justificación

- Juan lo pidió y coincide con el documento de alcance.
- Ids que no se pueden adivinar: un id de otra clínica no se obtiene sumando uno, lo que refuerza el alcance de [ADR-0005](0005-clinicSettings.md).
- El id existe antes de guardar: se puede crear un registro con sus hijos en una sola operación sin esperar el autoincremental, y facilita una futura sincronización o integración.
- La versión 7 evita el problema conocido de los UUID aleatorios en InnoDB (inserciones dispersas que fragmentan el índice principal).

## Alternativas consideradas

### `BINARY(16)`

Ocupa menos y el índice es más pequeño, pero Prisma lo trata como `Bytes`: cada lectura y escritura convierte, y los datos no se leen a simple vista al depurar. A la escala de una clínica la diferencia de tamaño no importa.

### UUID versión 4 (aleatorio, `crypto.randomUUID()`)

Sin utilidad propia, pero las inserciones caen en cualquier parte del índice y lo fragmentan a medida que crece.

### `DEFAULT (UUID())` en MySQL

Genera la versión 1, que como texto no queda ordenada, y el servidor no conoce el id hasta después de insertar.

### Enteros (la primera propuesta)

Lo más simple con la plantilla. Se descarta porque Juan pidió UUID.

### UUID solo en las tablas del dominio

Era la recomendación inicial (no tocar la seguridad de la plantilla). Juan decidió llevarlo a todas las tablas: un solo tipo de id en toda la BD.

## Modelo arquitectónico

```sql
`pet_id` char(36) NOT NULL,            -- UUID v7 generado por newId()
`own_id` char(36) NOT NULL,            -- FK a tbl_owners
`pet_create_by` char(36) DEFAULT NULL, -- FK a tbl_users
PRIMARY KEY (`pet_id`)
```

## Reglas de negocio

No aplica.

## Seguridad

Un UUID no es un permiso: el alcance de clínica y `requirePermission` siguen igual. Un UUID mal formado responde 400 antes de llegar a la BD.

## Autorización

No aplica.

## Auditoría

`aud_record_id` (`varchar(50)`) guarda el UUID sin cambios en la bitácora.

## Validaciones

Formato UUID (36 caracteres, con guiones) en todo id del dominio que llega en la petición.

## Integridad de datos

FK `char(36)` con la misma colación que la tabla a la que apuntan.

## Transacciones

Bloqueo con ids de texto ordenados; el resto de [ADR-0004](0004-integridad-transaccional.md) no cambia.

## Consecuencias

### Positivas

- Ids no adivinables y disponibles antes de insertar.

### Negativas

- Índices más grandes que con enteros (36 bytes por clave en vez de 4).
- Los catálogos de código siguen con enteros: hay que saber qué tipo de id lleva cada tabla (lo dice `LOCKABLE` y el nombre del validador).
- Se reescribió el esquema base de la plantilla en este proyecto: se aleja del template original.

## Riesgos

- Mezclar tipos por error (pasar un UUID a un validador de enteros): los validadores llevan el tipo en el nombre y los tests lo cubren.

## Impacto técnico

### Frontend

Los ids viajan y se comparan como texto; un formulario nuevo no envía id.

### Backend

`id.utils.js`, `transaction.service.js`, `validation.utils.js`, `pagination.utils.js`, `session.service.js`, `audit.service.js`, services de seguridad, `seed.js`, `dbProvision.js`.

### Base de datos

Claves `char(36)` en todas las tablas de datos (`bdtemplate.sql`, `0003_seed_admin_profile.sql`, `schema.prisma`).

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Tablas base de datos | UUID v7 `char(36)` | UUID v7 `char(36)` | Ninguna |
| Tablas del dominio | No existen | UUID v7 `char(36)` | Se crean así |
| Catálogos de código | Enteros fijos | Enteros fijos | Ninguna (salvo que Juan pida cambiarlos) |
| Bloqueo y validación | UUID y enteros según la entidad | Igual | Ninguna |

## Brechas identificadas

Ninguna más.

## Plan de implementación

Hecho el 2026-12-19 (ficha 1.0 del plan). Las tablas del dominio nacen con UUID en sus fases.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | UUID en todas las tablas de datos | [`0014-domainIds/2026-12-19-uuid-todas-las-tablas/`](0014-domainIds/2026-12-19-uuid-todas-las-tablas/01-implementacion.md) | Terminado (verificado en vivo; sin QA del verificador funcional) |

## ADR relacionados

[ADR-0001](0001-seguridad-autenticacion.md), [ADR-0002](0002-auditoria-trazabilidad.md), [ADR-0004](0004-integridad-transaccional.md), [ADR-0005](0005-clinicSettings.md), [DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md), [DEC-044](../decisiones/DEC-044-uuid-todas-las-tablas.md).

## Referencias

RFC 9562 (UUID, incluye la versión 7).
