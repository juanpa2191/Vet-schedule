# Patrón: reporte de un listado (Excel y PDF)

**Cuándo:** el usuario necesita lo que muestra una tabla, con sus filtros, **todas** las páginas. Decisión: [DEC-027](../decisiones/DEC-027-reportes-listados.md). Es la única forma permitida de "sacar la tabla completa": ningún listado pierde su tope.

## Servidor

1. **Separar el armado de la consulta del listado** en una función (`<x>ListQuery(args, scope)`) que devuelve `{ where, orderBy }`. La usan el listado paginado y el reporte: no hay un segundo camino de filtrado.
2. **Endpoint propio** `POST /api/<área>/<módulo>/export_<plural>`, con **permiso propio** (`export`), que recibe el mismo cuerpo que el listado más `format` (`xlsx` | `pdf`, regla `exportFormatRule`).
3. **Leer con `findExportRows`**: cuenta antes de leer; si pasa de `EXPORT_MAX_ROWS` (5.000) responde **422** pidiendo afinar filtros; si no hay filas, **422** sin generar archivo. Nunca corta en silencio. El parámetro `rows` se ignora.
4. **Presentar con `renderExport`** (`common/services/export.service.js`, `exceljs` + `pdfkit`), que solo presenta: no lee la BD ni calcula. Encabezado con logo, título, fecha de generación, número de filas y filtros aplicados; pie con los datos de la organización en cada página del PDF y al final de cada hoja. En Excel los importes van como número con dos decimales; en PDF, como texto formateado. Horizontal, encabezado repetido, páginas numeradas.
5. **Grupos y totales:** `groupKey` / `rowGroups` para agrupar filas (celdas combinadas en Excel, una vez por grupo en PDF), subtotales y total que **arma el módulo** con sus reglas (el servicio de export no suma).
6. **Las cifras son las de las reglas existentes**: el reporte llama a las mismas funciones que la pantalla. Lo que el usuario no puede ver (por permiso o alcance) no sale, y el encabezado dice qué se omitió.
7. **Exportar es lectura**: no va a la bitácora. Respeta el alcance del usuario igual que el listado.

## Cliente

- Botón Exportar de `MasterPage` (`exportOptions`), con el formato y, si hay reportes con otra forma, la lista de reportes. Deshabilitado con el listado vacío o cargando, con un tooltip que lo explica.
- La descarga pasa por `httpCliente` (`responseType: 'blob'`) para conservar la renovación de sesión y el manejo de errores.

## Reporte de un registro

Mismo patrón con `export_<entidad>` y `renderDocument`: una hoja "Resumen" con los campos y una hoja por tabla en Excel; todo seguido en PDF. Cada sección sale de la misma función que la pantalla.
