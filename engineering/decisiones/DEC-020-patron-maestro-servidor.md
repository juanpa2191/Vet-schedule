# DEC-020 — Los catálogos se declaran sobre un patrón reutilizable; el cambio de estado tiene permiso propio

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md), [0004](../adr/0004-integridad-transaccional.md)

## Contexto

El primer catálogo escrito a mano fueron unas 250 líneas en cuatro archivos, casi iguales para cada catálogo siguiente. Además, desactivar tiene otro impacto que corregir un nombre.

## Decisión

- **Fábrica repartida en `common/`:** `services/master.service.js` (`defineMaster`, `createMasterService`), `utils/masterValidation.utils.js` (`createMasterSchemas`), `utils/masterRouter.utils.js` (`createMasterControllers`, `createMasterRouter`).
- **Un catálogo son dos archivos:** `<módulo>.service.js` declara la config y exporta el service; `<módulo>.routes.js` monta `createMasterRouter`.
- **Rutas**, todas con `verifyToken → requirePermission → esquema → validate`:

  | Ruta | Permiso |
  | --- | --- |
  | `POST /pagination_<plural>` | `view` |
  | `GET /get_<entidad>` | `view` |
  | `GET /get_<plural>_select` | solo sesión ([DEC-018](DEC-018-selector-catalogos.md)) |
  | `POST /save_<entidad>` | `create` / `edit` |
  | `PUT /change_status_<entidad>` | **`changeStatus`** |
  | `PUT /delete_<entidad>` | `delete` |

- **`save` no toca el estado.** Un registro nace activo y se activa o desactiva solo con `change_status_*`.
- **La config es la lista blanca:** solo filtran y ordenan los campos declarados con `filter` y `sortable`.
- **Campos:** `required`, `maxLength`, `pattern`, `uppercase`, `editable` (fijo al crear), `unique` (control en el service + columna generada), `boolean`, `options` (lista cerrada), y `scopeField` (unicidad y selector dentro de un ámbito). `assertValues` para una regla entre campos al guardar.
- **Dependientes:** `dependents: [{ model, column, label, countDeleted? }]`, contados con el registro bloqueado; el error dice cuántos y de qué.
- **Bitácora funcional opcional** con `audit: { entity }`.
- El listado devuelve `statusCounts` para las pestañas por estado.

## Descartado

- **Cambiar el estado desde `save` con el permiso `edit`.**
- **Una carpeta nueva para la fábrica:** se reparte en las carpetas existentes.

## Qué implica

- Todo catálogo nuevo se declara con `defineMaster` y siembra cinco permisos. Uno que necesite algo que el patrón no cubre extiende el patrón (si sirve a varios) o se construye con `COMPLEX_CRUD`, con el motivo en su spec.
- Los tests del patrón viven en `test/common/`; los de cada catálogo prueban solo su config.
