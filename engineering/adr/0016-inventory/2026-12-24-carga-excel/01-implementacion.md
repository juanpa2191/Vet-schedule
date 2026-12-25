# Reporte de implementación: carga del inventario inicial desde Excel (fase 11, bloque C, fichas 11.13–11.19)

Fecha: 2026-12-25. Propuesta aceptada por Juan el 2026-12-25: [`propuesta.md`](propuesta.md).

| | |
| --- | --- |
| Implementado | Botón "Cargar desde Excel" en Entradas (solo con `inventory.entries.import`, del Administrador). Plantilla `.xlsx` con la hoja "Productos" (13 columnas, listas de tipo, unidad, IVA y vacunas de la clínica), "Instrucciones" y una hoja oculta de listas. Vista previa sin guardar con el resumen (lotes, productos nuevos y existentes, unidades), los errores fila por fila y los lotes que vencen pronto. Confirmar es todo o nada: valida otra vez bajo el bloqueo de la clínica y de los productos existentes, crea los productos nuevos y **una** entrada "Inventario inicial" con una línea por fila; un producto existente no cambia. Idempotente por clave |
| Archivos | `database/migrations/0033_seed_inventory_import_permission.sql`; servidor: `inventoryImportTerms.js` y `inventoryImport.service.js` (nuevos), `stockMovements.service.js` (`insertEntry` con `tx`), `products.service.js` (`insertProduct` con `tx`), rutas, validación y controller del módulo, `permissions.constants.js`, `seed.js`, `package.json` (`exceljs` 4.4.0 y `unzipper` 0.12.5 en `overrides`); cliente: `stockMovementsApi.js`, `ImportDialog.jsx`, `EntriesPage.jsx`, `inventoryTerms.js`; `e2e/tests/09-inventory-import.spec.js` |
| Arquitectura | El alta de la entrada y la de un producto se partieron en una función que recibe `tx` (sin cambio de comportamiento), y la carga las reutiliza dentro de su transacción. El archivo viaja en base64 (hasta 700 KB) y se lee dos veces, sin guardarse. Se leen los valores de las celdas (de una fórmula, su resultado guardado) |
| Verificación | Tests unitarios (lectura de fechas y números, errores por fila, plantilla leída de vuelta, vista previa sin escrituras, confirmación con bloqueos y una sola entrada, todo o nada); aislamiento contra MySQL: una carga en A con el nombre del producto de B crea uno propio de A y B queda igual; recorrido en el navegador con un error y luego la carga corregida |
| Tests | `inventoryImportTerms.test.js` (6), `inventoryImport.service.test.js` (7), 1 caso nuevo de aislamiento, `ImportDialog.test.jsx` (3), `09-inventory-import.spec.js` |
| Riesgos | Un `.xlsx` muy comprimido puede pesar más al abrirse; se limita el archivo a 700 KB y a 1.000 filas. `exceljs` trae alertas moderadas en `uuid` y `minimatch` (las de severidad alta quedaron resueltas) |
| Pendiente | Actualizar en masa datos de productos existentes (precio, mínimo) quedó fuera, como decía la propuesta |
| Documentación | ADR-0016 ("Cambios" y brecha cerrada), `STACK`, DEC-043 (permiso 415 en el rango 410–419) |
