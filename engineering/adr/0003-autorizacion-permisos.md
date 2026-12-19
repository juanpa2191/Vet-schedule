# ADR-0003: Autorización basada en permisos

## Estado

`Aceptado` como **base** de la plantilla.

## Contexto

Usuarios con perfiles, un menú armado desde la BD y acciones de distinta sensibilidad (ver, crear, editar, eliminar, cambiar estado, asignar, exportar, aprobar). En las plantillas heredadas el modelo de permisos suele existir en la BD pero no aplicarse en las rutas, el "superadmin" es un `if` por id, y los permisos se copian al crear el usuario.

## Problema

Cómo decidir, en cada petición, si un usuario puede ejecutar una acción, de forma que un cambio de permisos tenga efecto inmediato y que la regla sea visible y auditable.

## Decisión

1. **El backend es la autoridad.** Toda ruta de negocio verifica el permiso antes de ejecutar. Una ruta sin verificación explícita es un defecto, no una ruta pública.
2. **Middleware declarativo en la ruta:** `requirePermission(perId)` después de `verifyToken`. Acepta un id, una función `(req) => perId` (crear o editar según el body) o una lista (cualquiera de ellos).
3. **Permisos efectivos resueltos en el servidor desde la BD en cada petición**, no desde el token ni desde la petición. El JWT lleva el perfil, no la lista de permisos.
4. **`tbl_profile_permissions` es la fuente de los permisos del perfil; `tbl_user_permissions`, de las excepciones individuales**, que conceden o niegan. Permiso efectivo = (perfil ∪ concedidos) − negados ([DEC-026](../decisiones/DEC-026-permisos-usuario-conceder-negar.md)).
5. **Visibilidad de páginas** por `tbl_page_permissions` (y páginas puntuales por usuario en una tabla puente), nunca por columnas CSV.
6. **El frontend usa `hasPermission` como experiencia de uso**, no como seguridad.
7. **El catálogo de permisos se expone por API** (`get_catalog`) desde una constante única del servidor; el cliente no tiene copia.
8. **Sin superusuarios en código.** El administrador es un perfil con todos los permisos, sembrado por el seed.
9. **Acciones del catálogo:** `view`, `create`, `edit`, `delete`, `changeStatus`, `assign`, `export`, y una por transición de workflow. No se crean permisos sin funcionalidad que los use. Los ids no se renumeran ni se reutilizan.
10. **Sin permiso explícito, se deniega.**
11. **Sobre uno mismo**, como mínimo, nadie se elimina. Cualquier otra restricción (autoconcesión) se decide por proyecto y cierra todos sus caminos.
12. **Toda concesión o revocación se audita**, una fila por permiso, como cambio del permiso **efectivo**.
13. **Alcance de datos** (si el sistema lo tiene: por sede, proyecto, cliente): se resuelve en el servidor, se verifica en cada consulta, y fuera de él responde 404. Un permiso propio da acceso a todo el alcance.

## Justificación

- La resolución en cada petición hace que un cambio de perfil llegue de inmediato a todos sus usuarios, con la misma sesión.
- El middleware en la ruta hace la autorización visible de un vistazo y auditable por revisión.
- Las excepciones que niegan permiten quitarle algo a un usuario puntual sin tocar su perfil.

## Alternativas consideradas

### Permisos embebidos en el JWT

Quedan desactualizados hasta que el token vence. Descartado.

### RBAC puro (solo roles)

No permite excepciones por usuario sin crear perfiles a medida.

### Autorización en la BD (vistas o procedimientos)

Esconde la regla fuera del código y no conoce el contexto de la petición.

## Consecuencias

### Positivas

- Un solo lugar decide; los cambios son inmediatos; nada depende de ids especiales.

### Negativas

- Una consulta de permisos por petición protegida (cacheable si hiciera falta, con invalidación al cambiar permisos).
- Cada permiso nuevo exige constante, migración y seed.

## Riesgos

- Una ruta nueva sin `requirePermission` (mitigación: checklist de `ENDPOINT_STANDARD` y, idealmente, un test que recorra las rutas).
- `hasPermission(undefined)` en el cliente mientras carga el catálogo (mitigación: `canDo`).

## Impacto técnico

### Backend

`requirePermission.middleware.js`, `effectivePermissions.service.js` (`hasEffectivePermission`, `getEffectivePermissionIds`, `findUsersWithPermission`), `permissions.constants.js`, `seed.js`.

### Base de datos

`tbl_permissions`, `tbl_pages`, `tbl_profile_permissions`, `tbl_page_permissions`, `tbl_user_permissions` (con columna concede/niega y `CHECK`), `tbl_user_pages`.

### Frontend

`AuthContext` (`hasPermission`, `permissionsCatalog`), `canDo`, `PermissionsDrawer` (dice de dónde sale cada permiso: perfil, quitado o propio).

## ADR relacionados

[ADR-0001](0001-seguridad-autenticacion.md), [ADR-0002](0002-auditoria-trazabilidad.md).
