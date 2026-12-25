# Propuesta de cambio: carga inicial del inventario desde Excel

> Fase 11, bloque C ([`docs/plan-v1.md`](../../../../docs/plan-v1.md)). Estado: **Aceptada** por Juan el 2026-12-25 ("lo apruebo asi"), con la dependencia `exceljs`. Sale de las brechas de [ADR-0016](../../0016-inventory.md) ("Carga masiva del inventario inicial desde Excel").

| | |
| --- | --- |
| **Problema** | Una clínica que empieza a usar la app tiene cientos de productos con lotes; hoy los crea uno por uno y registra una entrada con todas las líneas a mano |
| **Comportamiento actual** | ADR-0016 deja el inventario inicial como una entrada (proveedor "Inventario inicial") o ajustes, producto por producto |
| **Comportamiento deseado** | La clínica descarga una plantilla, la llena en Excel, la sube, ve una vista previa con los errores fila por fila y confirma: se crean los productos que faltan, sus lotes y **una sola entrada** con todo el stock inicial |
| **Clasificación** | Cambio en un módulo existente (`inventory/stockMovements` y `inventory/products`), con dependencia nueva |
| **Módulos afectados** | `inventory/products`, `inventory/stockMovements` |
| **Archivos afectados** | Un archivo nuevo `server/src/modules/inventory/stockMovements/inventoryImport.service.js` y sus términos; la función de alta de entrada de `stockMovements.service.js` pasa a aceptar un `tx`; rutas y validación del módulo; pantalla nueva en `client/src/views/inventory/entries/`; una migración de permiso |

## Preguntas al pedido

- **¿Es real?** Sí: es lo primero que hace una clínica nueva, y la venta a varias clínicas (ADR-0015) lo repite en cada una.
- **¿Ya existe algo?** La entrada de compra ya crea lotes y movimientos `ENTRY` bajo el bloqueo de cada producto; la carga reutiliza esa función en vez de escribir otra.
- **¿Más simple?** Un CSV evitaría la librería, pero en Colombia el separador y los acentos dan problemas al abrirlo en Excel, y no permite listas desplegables. Se propone `.xlsx` (ver "Alternativas").
- **¿Choca con una regla?** Agrega una dependencia: `exceljs`, la que [`STACK`](../../../STACK.md) y [DEC-027](../../../decisiones/DEC-027-reportes-listados.md) ya nombran para los reportes. Requiere aprobación.

## Decisión propuesta

1. **Plantilla descargable** (`GET /api/inventory/stockMovements/import_template`), generada por el servidor con `exceljs`: hoja "Productos" con las columnas y listas desplegables, y hoja "Instrucciones". Columnas:
   - Código (opcional), Nombre, Presentación (opcional), Tipo (Medicamento, Vacuna, Insumo, Venta), Unidad (la lista fija del producto), Stock mínimo (opcional), Precio de venta con IVA (opcional), IVA (19 %, 5 %, exento, excluido; por defecto 19 %), Vacuna del catálogo (opcional, solo tipo Vacuna).
   - Lote, Vencimiento (obligatorios salvo tipo Venta), Cantidad, Costo unitario (opcional).
   - Una fila por lote: un producto con tres lotes ocupa tres filas con los mismos datos de producto.
2. **Vista previa sin guardar** (`POST …/preview_import`): el archivo viaja en base64 (como la firma del usuario) y el servidor lo lee y valida todo sin escribir. Responde cuántos productos son nuevos, cuántos ya existen, cuántos lotes y unidades entran, y **cada error con su fila y columna** ("Fila 14, Vencimiento: la fecha ya pasó").
3. **Confirmar** (`POST …/confirm_import`, con clave de idempotencia): el cliente vuelve a mandar el mismo archivo, el servidor lo valida de nuevo y, si no hay errores, en **una sola transacción**:
   - crea los productos que no existen;
   - un producto que ya existe (mismo código, o mismo nombre y presentación) **no se modifica**: solo recibe sus lotes y su stock;
   - crea los lotes y **una entrada** con proveedor "Inventario inicial", la fecha de hoy de la clínica y una línea `ENTRY` por fila.
   - **Todo o nada:** un solo error en el archivo y no se guarda ninguna fila.
4. **Deshacer** una carga equivocada: se anula la entrada con la anulación que ya existe (vuelve el stock a cero si nada salió); los productos creados quedan y se pueden inactivar.
5. **Límites:** solo `.xlsx`, hasta 700 KB (cabe en el límite de 1 MB del cuerpo JSON una vez en base64) y **1.000 filas** por archivo. Se leen los valores de las celdas, nunca fórmulas ni macros; un archivo con más hojas usa solo "Productos".
6. **Reglas de cada fila:** las del alta de producto y de la entrada (ADR-0016): lote y vencimiento obligatorios salvo tipo Venta, lote vencido rechazado, cantidad mayor que cero con hasta 2 decimales, importes como texto a `Prisma.Decimal` ([DEC-024](../../../decisiones/DEC-024-aritmetica-monetaria.md)), sin filas repetidas de producto y lote. La vista previa avisa, sin bloquear, los lotes que vencen dentro de los días de alerta de la clínica.
7. **Bloqueo:** confirmar bloquea los `PRODUCTO` que ya existen y que aparecen en el archivo, en orden ([ADR-0004](../../0004-integridad-transaccional.md)); los nuevos se crean dentro de la misma transacción.
8. **Permiso nuevo** `inventory.entries.import` (415, página Entradas): **solo el Administrador**. Bitácora de la entrada como hoy, más una línea con el nombre del archivo y el número de filas.
9. **Pantalla:** botón "Cargar desde Excel" en Entradas, con tres pasos: descargar la plantilla, subir el archivo y revisar la vista previa, confirmar.

## Impacto

| Área | Impacto (o "no aplica") |
| --- | --- |
| Base de datos | Solo la migración del permiso 415 (asignado al perfil Administrador de cada clínica) |
| API | Tres endpoints nuevos en `inventory/stockMovements` |
| Backend | Lectura del Excel, validación por fila, reutilización del alta de entrada con `tx` |
| Frontend | Diálogo de carga en tres pasos |
| Permisos | `inventory.entries.import` para el Administrador |
| Transacciones y bloqueos | Una transacción, bloqueo de los productos existentes en orden |
| Idempotencia | Clave en confirmar (doble clic o reintento no carga dos veces) |
| Auditoría | La de la entrada, más archivo y filas |
| Invariantes | Las del inventario siguen (stock desde movimientos, nunca negativo) |
| Tests | Unitarios de lectura y validación (fila vacía, tipo inválido, fecha en texto, número con coma decimal, producto existente, lote repetido, 1.001 filas); aislamiento: un producto de otra clínica con el mismo código no se toca; e2e: plantilla, vista previa con un error, confirmar, stock visible |

## Alternativas

| Alternativa | A favor | En contra |
| --- | --- | --- |
| CSV | Sin dependencia nueva | Separador y acentos según la configuración de Excel; sin listas desplegables; más errores de la clínica |
| Leer `.xlsx` en el navegador | El servidor solo recibe filas | Igual se necesita una librería (en el cliente) y el servidor debe validar todo de nuevo |
| Guardar el archivo entre la vista previa y la confirmación | No se sube dos veces | Hay que guardar archivos temporales; hoy no hay almacenamiento de archivos |
| **`.xlsx` con `exceljs` en el servidor, subir dos veces** (recomendada) | Plantilla con listas, una sola validación, sin archivos guardados | Dependencia nueva y el archivo viaja dos veces |
| Actualizar también datos de productos existentes (precio, mínimo) | Sirve para cambios masivos | Otro riesgo y otra vista previa; queda para después |

## Riesgos

- Un archivo grande o malicioso (zip comprimido de más): se limita el tamaño antes de abrirlo y el número de filas al leerlo.
- Fechas que Excel guarda como número o como texto: la lectura acepta las dos y la vista previa muestra la fecha entendida.

## Documentación a actualizar

ADR-0016 ("Cambios" y brecha cerrada), `STACK` (`exceljs` instalado), `REUSE_CATALOG` si la lectura de Excel queda como utilidad compartida, `PROJECT_STATE`.

## Desglose en tareas

| # | Ficha | Capa |
| --- | --- | --- |
| 11.13 | Instalar `exceljs` en el servidor; migración del permiso 415 | Servidor + BD |
| 11.14 | Alta de entrada que acepta un `tx` (sin cambio de comportamiento) | Servidor |
| 11.15 | Plantilla descargable | Servidor |
| 11.16 | Lectura y validación por fila (`inventoryImportTerms.js`, sin BD) | Servidor |
| 11.17 | Vista previa y confirmación con idempotencia | Servidor |
| 11.18 | Diálogo "Cargar desde Excel" en Entradas | Cliente |
| 11.19 | Aislamiento y recorrido e2e de la carga | Tests + CI |

## Requiere aprobación explícita

Sí: dependencia nueva (`exceljs`) y permiso nuevo.
