# DEC-027 — Reportes de los listados en Excel y PDF, con sus filtros y sin paginar

**Tipo:** Obligatoria · Base · **ADR:** [0003](../adr/0003-autorizacion-permisos.md) · Excepción acotada a [DEC-013](DEC-013-paginacion.md)

## Contexto

Exportar lo que muestra una tabla con sus filtros, todas las páginas. El tope de `paginate` lo impide a propósito, y no debe abrirse.

## Decisión

- **Un endpoint de reporte por listado** (`POST …/export_<plural>`), aparte del paginado, con **permiso propio** (`export`). Recibe el mismo cuerpo que el listado más `format` (`xlsx` | `pdf`) y responde el archivo.
- **Mismos filtros por construcción:** el `where` y el orden salen de la misma función que el listado (`<x>ListQuery`), con el mismo alcance. No hay un segundo camino de filtrado.
- **Sin paginar, con tope** `EXPORT_MAX_ROWS` (5.000): se cuenta antes de leer; si se pasa, **422** pidiendo afinar filtros. **Vacío: 422** sin generar archivo (`allowEmpty` para los reportes de un registro que se muestran aunque estén vacíos). Nunca se corta en silencio.
- **Se genera en el servidor** con `exceljs` y `pdfkit` (`common/services/export.service.js`), que solo presenta: no lee la BD ni calcula. Encabezado con logo, título, fecha, número de filas y filtros; pie con los datos de la organización; horizontal, encabezado repetido, páginas numeradas. Importes como número en Excel y como texto formateado en PDF.
- **Agrupación y totales:** `groupKey`, `rowGroups` (celda del grupo combinada en Excel y repetida al cambiar de página en PDF), subtotales y total que arma el módulo con sus reglas.
- **Reporte de un registro** (`export_<entidad>`, `renderDocument`): hoja "Resumen" más una hoja por tabla en Excel; todo seguido en PDF. Cada sección sale de la misma función que la pantalla, y lo que el usuario no puede ver no sale (el encabezado lo dice).
- **Cliente:** botón Exportar de `MasterPage` (`exportOptions`), deshabilitado con el listado vacío o cargando.

## Descartado

- **Quitar el tope o un parámetro `all: true`:** abriría cualquier listado.
- **Generarlo en el cliente página por página:** muchas peticiones y datos que cambian entre páginas.
- **Tope de 20.000 filas:** PDF demasiado largo.

## Qué implica

- Exportar es lectura: no va a la bitácora. El test guardián de alcance (si existe) revisa también los handlers de reporte.
- Patrón completo: [`LIST_EXPORT`](../patterns/LIST_EXPORT.md).
