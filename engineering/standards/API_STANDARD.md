# Estándar de API

Contrato HTTP entre cliente y servidor. El pipeline de cada ruta (autenticación, permiso, validación) es [`ENDPOINT_STANDARD`](ENDPOINT_STANDARD.md); aquí va la forma de las peticiones y respuestas.

## URLs y verbos

Todas bajo `/api`, montadas en `server/src/modules/main.routes.js` como `/api/<área>/<módulo>`. Las acciones van en la URL:

| Acción | Verbo | URL | Ejemplo |
| --- | --- | --- | --- |
| Listado paginado | `POST` | `/pagination_<plural>` | `POST /api/security/profiles/pagination_profiles` |
| Crear o editar | `POST` | `/save_<entidad>` (crea si el id no viene) | `POST /api/security/profiles/save_profile` |
| Obtener uno | `GET` | `/get_<entidad>` | `GET /api/admin/identityDocuments/get_identity_document?iddId=3` |
| Selector de catálogo | `GET` | `/get_<plural>_select` | [DEC-018](../decisiones/DEC-018-selector-catalogos.md) |
| Cambiar estado de visibilidad | `PUT` | `/change_status_<entidad>` | [DEC-020](../decisiones/DEC-020-patron-maestro-servidor.md) |
| Eliminar (lógico) | `PUT` | `/delete_<entidad>` | `PUT /api/security/profiles/delete_profile` |
| Transición de estado | `POST` | `/<acción>_<entidad>` | `POST /api/<área>/<módulo>/approve_<entidad>` |
| Vista previa calculada | `POST` | `/preview_<algo>` | Solo lectura, misma función que al guardar |
| Reporte | `POST` | `/export_<plural>` | [DEC-027](../decisiones/DEC-027-reportes-listados.md) |

Los listados usan `POST` porque llevan filtros en el body. Una ruta `/api/*` que no existe responde 404 en JSON, nunca el HTML de la SPA.

## Peticiones

- Ids en camelCase con el prefijo de la tabla: `proId`, `useId`, `staId`. Los de tablas de datos son **UUID en texto** (`"proId": "01940f3e-…"`); los de catálogos fijos (`staId`, `perId`) son enteros ([ADR-0014](../adr/0014-domainIds.md)).
- **Nunca** se envía el autor ni la identidad de la sesión (`useBy`, `updatedBy`, `userId`…): el servidor los toma de la cookie ([DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md)). Solo viaja el id del registro objetivo.
- Listados: `{ first, rows }` o `{ page, limit }`, más `sortField`, `sortOrder` (`1` asc, `-1` desc) y los filtros. Un rango viaja como `<campo>From` y `<campo>To` ([DEC-022](../decisiones/DEC-022-filtros-listados.md)).
- Importes y porcentajes viajan como **texto** (`"1234567.50"`), nunca como número de JavaScript ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)).
- Fechas sin hora como `AAAA-MM-DD`; con hora, ISO en UTC.

## Encabezados y cookies

| Nombre | Dirección | Uso |
| --- | --- | --- |
| Cookie `token` | servidor → navegador | Access token JWT, 15 min, `httpOnly`, `sameSite: Strict`, `secure` en producción |
| Cookie `refresh_token` | servidor → navegador | Refresh opaco, 7 días, rotado en `POST /api/auth/refresh` |
| Cookie `id` | servidor → navegador | Caché del perfil para pintar la UI. **No** es fuente de verdad y no se envía al servidor |
| `Idempotency-Key` | cliente → servidor | UUID obligatorio al **crear** y en transiciones. Generado al abrir el formulario |
| `Authorization: Bearer` | cliente → servidor | Alternativa para clientes que no son navegador |

## Respuestas exitosas

| Acción | Forma |
| --- | --- |
| Listado | `{ results: [...], total, page, limit, totalPages }` (y `statusCounts` si la pantalla tiene pestañas por estado) |
| Crear | `{ message, <x>Id }` |
| Editar / eliminar / transición | `{ message }` |
| Consulta | El objeto o arreglo pedido, en camelCase |
| Selector | `[{ value, label, ... }]` |
| Reporte | El archivo (`xlsx` o `pdf`), nunca JSON con filas |

Los `results` son DTOs en camelCase, nunca filas crudas de Prisma. Si muestran autoría, incluyen `updatedByName` ([DEC-014](../decisiones/DEC-014-autor-por-nombre.md)). Nunca incluyen secretos, hashes ni tokens. El detalle de un agregado con ciclo de vida devuelve `allowedActions`, que el cliente cruza con los permisos.

## Errores

Siempre `{ success: false, message }`, y `data` solo cuando el cliente necesita actuar (por ejemplo, el registro existente en un duplicado). El detalle de qué produce cada código está en [`ERROR_HANDLING_STANDARD`](ERROR_HANDLING_STANDARD.md).

| Código | Significado |
| --- | --- |
| 400 | Datos inválidos (`validate` agrega `errors: [{ field, message }]`) o regla de negocio incumplida |
| 401 | Sin sesión o sesión vencida (el cliente intenta renovarla una vez) |
| 403 | Autenticado pero sin permiso, o una acción prohibida sobre uno mismo |
| 404 | Registro inexistente, ya eliminado o fuera del alcance del usuario |
| 409 | Duplicado detectado por la BD, interbloqueo, o el estado actual no admite la acción |
| 422 | `Idempotency-Key` reutilizada con otro contenido u otro autor; reporte que supera el tope o vacío |
| 429 | Límite de peticiones |
| 503 | BD no disponible o espera de bloqueo agotada (el cliente reintenta una vez) |
| 500 | Error no clasificado; en producción con mensaje genérico |

## Tiempo real

Eventos de Socket.IO dirigidos a `user:<useId>` cuando el dato es de un usuario; eventos globales de refresco (`refresh-<módulo>`) solo cuando no llevan datos. Se emiten después del commit.
