# DEC-051 — Los filtros van en el encabezado de la tabla; en el teléfono, en un panel que sube desde abajo

**Tipo:** Obligatoria · 2026-12-29 · **ADR:** [0024](../adr/0024-visualStandards.md) · **Reemplaza en parte a:** [DEC-022](DEC-022-filtros-listados.md) (el botón Filtros con `FilterPopper`)

## Contexto

Filtrar exigía abrir un panel flotante y después escribir. En pantalla grande es más directo filtrar sobre cada columna; en el teléfono, un panel que sube desde abajo y se cierra al filtrar.

## Decisión

- **Desde `md`:** la tabla lleva una segunda fila en el encabezado con el filtro de cada columna (`FilterRow`). Se aplica solo, 300 ms después del último cambio. Sobre las acciones, "Limpiar filtros"; en una tabla sin acciones, al final de la última columna.
- **Bajo `md` (tarjetas):** `FilterButton` abre `FilterSheet`. Lo elegido **no se aplica hasta "Filtrar"**, que cierra el panel; cerrarlo de otra forma lo deja como estaba. Con filtros puestos, "Limpiar" queda al lado del botón.
- **Cada filtro se declara una sola vez** en la página: `{ key, column, label, type, options?, facet?, resets?, short?, full? }`. `column` es el `field` de la columna donde va; una columna puede tener varios. Los mismos campos y el mismo estado (`useListFilters`) van a `DataTable` (`filterFields`, `filters`) y a `FilterButton`.
- **Tipo según la columna:** texto → `text`; lista cerrada, catálogo o relación → `select` (con buscador; opciones de [DEC-050](DEC-050-opciones-filtros-segun-datos.md)); fecha → dos `date` (desde y hasta); importe → `amount`. El estado sigue en las pestañas con conteo.
- **Importes:** se escribe como se ve y encuentra los que **empiezan** por eso: "18" encuentra $18.600 y $180.000. Con coma, la parte entera es exacta. Servidor: `amountFilterRule` y `amountFilter`, sobre centavos enteros ([DEC-024](DEC-024-aritmetica-monetaria.md)).
- Un filtro nuevo va también en el reporte del listado, si lo tiene.

## Descartado

- **Importe exacto:** obliga a saber el valor completo. **Rango desde/hasta:** dos cajas más por columna.
- **Repetir el estado en su columna:** ya está en las pestañas, con conteo.

## Dónde

`client/src/ui-component/extended/`: `FilterRow.jsx`, `FilterSheet.jsx`, `FilterControl.jsx`, `FilterButton.jsx`, `DataTable.jsx` · `client/src/hooks/useListFilters.js` · `server/src/common/utils/`: `pagination.utils.js`, `validation.utils.js`
