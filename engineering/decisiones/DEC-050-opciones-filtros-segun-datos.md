# DEC-050 — Los desplegables de filtro ofrecen solo los valores que hay en los datos, y dependen entre sí

**Tipo:** Obligatoria · 2026-12-29 · **ADR:** [0024](../adr/0024-visualStandards.md) · **Completa:** [DEC-022](DEC-022-filtros-listados.md)

## Contexto

Un desplegable de filtro lleno con el catálogo completo ofrece valores que no traen ningún registro: todos los departamentos del país aunque los clientes estén en dos, o todas las categorías aunque el tipo elegido solo use tres.

## Decisión

- Cada listado con desplegables expone `POST /get_<plural>_filter_options`, con el **mismo cuerpo y permiso** que `pagination_<plural>`. Responde `{ <key>: [{ value, label, count }] }` por cada desplegable.
- **Cada desplegable se calcula con todos los filtros menos el suyo** (y la pestaña de estado). `count` es la cantidad de registros, no de filas hijas.
- El valor elegido se conserva en su lista aunque quede con 0.
- **Dependientes** (departamento → municipio): el padre se calcula sin él ni su hijo; el hijo se limita al padre elegido. En el cliente, cambiar el padre limpia el hijo (`resets`).
- **Cliente:** un campo de filtro con `facet: true` toma sus opciones de la respuesta y las muestra con su conteo ("Activo (98)"). `useFilterOptions` las pide; en `MasterPage`, con `filterOptionsRequest`.
- Una lista corta y fija (los perfiles en usuarios) puede seguir pasando sus `options`.

## Descartado

- **Calcular las opciones en el cliente con las filas cargadas:** solo verían la página visible.
- **Enviarlas dentro de la respuesta del listado:** acopla cada página a varios conteos más.

## Qué implica

- Un listado nuevo con desplegables reutiliza el mismo `where` de su paginación con `countBy`, `facetOptions` y `withoutFilters`: no hay un segundo camino de filtrado.

## Dónde

`server/src/common/utils/facets.utils.js` (y su test) · `client/src/hooks/useFilterOptions.js` · `client/src/ui-component/extended/MasterPage.jsx`
