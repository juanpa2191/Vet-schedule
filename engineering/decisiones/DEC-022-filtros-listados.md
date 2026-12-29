# DEC-022 — Los listados filtran por campo con un panel de filtros y el estado con pestañas

> **Reemplazada en parte** por [DEC-051](DEC-051-filtros-en-encabezado.md) (2026-12-29): el botón Filtros con `FilterPopper`. Los filtros van en el encabezado de la tabla y, en el teléfono, en `FilterSheet`. Las opciones de los desplegables: [DEC-050](DEC-050-opciones-filtros-segun-datos.md). Lo demás sigue vigente.

**Tipo:** Obligatoria · Base

## Contexto

Se probó un solo campo de búsqueda libre: con listados de negocio no alcanza (hay que filtrar por tipo, rango de fechas, rango de importes y relaciones a la vez).

## Decisión

- **Cliente:** botón **Filtros** a la izquierda de la cabecera, con el número de filtros activos, que abre `FilterPopper` con un campo por filtro y "Limpiar". A la derecha, pestañas por estado con conteo y el botón de crear.
  - Cada página declara `filterFields`: `{ key, type, label, props?, grid? }`. `key` es el parámetro de la petición; un rango (`calendar-range`, `number-range`) viaja como `<key>From` y `<key>To`.
  - Se aplican 300 ms después del último cambio y el listado vuelve a la página 0. El texto viaja recortado; lo vacío no viaja.
  - Las pestañas cuentan dentro de los filtros.
  - Listas cerradas con `SearchSelect`; catálogos con `SelectSocket`; listas grandes buscadas en el servidor.
  - `filterFields` estable (constante o `useMemo`).
- **Servidor:** cada filtro se valida con `express-validator` y se agrega con los helpers de `pagination.utils.js` (`containsFilter`, `idFilter`, `dateRangeFilter`, `numberRangeFilter`) dentro de **`filtersWhere`**:
  - Los filtros van en un `AND`, nunca sueltos en el `where`: un filtro no pisa otra condición sobre la misma columna; en particular, **un filtro nunca reemplaza el alcance del usuario**, se suma.
  - Rango de fechas inclusivo en los dos extremos (`AAAA-MM-DD`).
  - Se sigue aceptando `search` para los selectores con búsqueda en el servidor.
- **Alertas combinables:** además de las pestañas por estado, un listado puede tener una fila de alertas con conteo (condiciones calculadas por el servidor) que se suman a la pestaña.

## Descartado

- **Búsqueda única junto a los filtros:** duplica lo mismo.
- **Filtrar en memoria sobre la página cargada:** solo filtraría las filas visibles.

## Dónde

`common/utils/pagination.utils.js` · `common/utils/validation.utils.js` · `client/src/ui-component/extended/FilterPopper.jsx`, `FilterButton.jsx`, `MasterPage.jsx` · `client/src/hooks/useListFilters.js`
