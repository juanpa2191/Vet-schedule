# DEC-021 — Las pantallas de catálogos se declaran sobre `MasterPage`

**Tipo:** Obligatoria · Base · Contraparte en el cliente de [DEC-020](DEC-020-patron-maestro-servidor.md)

## Contexto

La primera pantalla de catálogo tenía unas 280 líneas entre página y diálogo, casi iguales a las de cualquier otro catálogo.

## Decisión

- **`ui-component/extended/MasterPage.jsx`** compone lo existente: `MainCard`, `FilterButton` + `FilterPopper`, `StatusTabs`, `DataTable` (con confirmación), `StatusChip`, `LastModifiedCell` y `MasterDialog.jsx` (crear y editar).
- **`api/services/masterApi.js`** (`createMasterApi(base, { entity, plural })`) da las seis llamadas estándar; cada catálogo las expone desde su `api/requests/<módulo>Api.js`.
- **Una pantalla de catálogo se declara:** `title`, `idField`, `api`, `permissions` (la entrada del catálogo de permisos), `columns`, `filterFields`, `formFields` (`editable: false` para lo que no se edita), `defaultSort`, `rowLabel`, `feminine`. Constantes fuera del componente.
- **Pestañas por estado** (Todos / Activos / Inactivos) con conteo (`statusCounts`).
- **Acciones por fila** según permiso: editar, activar/desactivar (desactivar confirma) y eliminar (confirma).
- **Después de cada escritura se recarga la página actual**, para que conteos y pestañas sigan exactos.
- **Teléfono:** `DataTable` pasa a tarjetas, `StatusTabs` a un menú, los botones bajan de línea.
- **Extensiones:** `dialog` (diálogo propio para un registro que no es catálogo pero comparte el listado), `navigation` + `reloadKey` (agregado con rutas propias, [DEC-028](DEC-028-agregado-modal-ruta-pestanas.md)), `header` (indicadores), `renderCard` (vista de tarjetas), `exportOptions` ([DEC-027](DEC-027-reportes-listados.md)).

## Descartado

- **Actualizar la fila en memoria:** deja mal los conteos y muestra en "Activos" una fila recién desactivada.

## Qué implica

- Una pantalla de catálogo nuevo es su archivo de API más una página declarativa. Lo que `MasterPage` no cubre se agrega a `MasterPage` si sirve a varios, o se compone a mano con el motivo en la spec.
- **Ampliado el 2026-12-29** con lo traído de la plantilla: `exportRequest` (reporte, [DEC-027](DEC-027-reportes-listados.md)), `filterOptionsRequest` ([DEC-050](DEC-050-opciones-filtros-segun-datos.md)) y `signal` ([DEC-053](DEC-053-campos-visibles-en-movil.md)); los filtros siguen [DEC-051](DEC-051-filtros-en-encabezado.md), no `FilterPopper`. Aquí se conservan los nombres `idField`, `permissions` y `labelPlural` (la plantilla usa `api.idField`, `permissionBase` y `plural`).
