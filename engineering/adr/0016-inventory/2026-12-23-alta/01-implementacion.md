# ADR-0016 · Alta del inventario — reporte de implementación

**Fecha:** 2026-12-23 · **Pedido:** Juan aprobó el ADR con sus quince valores ("Aprobar así") y pidió implementarlo ("Sí, impleméntala").

## Implementado

| Ficha del plan | Qué quedó |
| --- | --- |
| 9.1 | [DEC-047](../../../decisiones/DEC-047-area-inventory.md) (área `inventory`), registrada en `MODULE_STANDARD`; DEC-043 con los prefijos `prd`, `plt`, `sen`, `smv`, los rangos 400–419 y el `LOCK_ORDER` |
| 9.2 – 9.4 | `0027_inventory.sql`: `tbl_products`, `tbl_product_lots`, `tbl_stock_entries`, `tbl_stock_movements` con `CHECK` de tipo, unidad y signo y FK compuestas por clínica; `cli_inventory_expiry_days` en `tbl_clinics` (60); `plt_id` en `tbl_vaccinations`. `0028_seed_inventory_permissions.sql`: grupo Inventario, páginas Productos, Entradas y Movimientos, permisos 400–414 y la matriz del ADR para los perfiles base de todas las clínicas. `db pull` |
| 9.5 | `PRODUCTO` y `ENTRADA_INVENTARIO` en `LOCKABLE` y `LOCK_ORDER`; las tres tablas con `cli_id` en `CLINIC_SCOPED_MODELS`; ADR-0004 al día |
| 9.6 | `stockMovementsTerms.js` y `productsTerms.js`: tipos y signos, cantidades como texto decimal (`Prisma.Decimal`, DEC-024), FEFO, vencimiento y alertas, sin BD |
| 9.7 – 9.9 | `inventory/products`: listar con stock y alertas (filtro y conteos), ficha con lotes visibles en orden FEFO, selector, alertas del inicio, crear (lote interno para productos sin lotes) y editar bajo bloqueo, activar e inactivar. Un producto no se elimina |
| 9.10 – 9.13 | `inventory/stockMovements`: entrada con hasta 50 líneas (crea o reutiliza el lote), anulación que rechaza dejar un lote negativo, salida (uso en paciente, consumo, entrega), ajuste y baja con motivo, historial y listado de entradas con filtros. Idempotencia por clave en cada escritura |
| 9.14 | `clinical/vaccinations`: lote del inventario obligatorio si la vacuna tiene productos (también al atender una cita), se copia número, vencimiento y laboratorio, una dosis se descuenta al cerrar (409 sin existencias), anular devuelve la dosis y corregir el lote la mueve; `get_vaccination_lots` |
| 9.15 | Datos de la clínica: días de aviso de vencimiento (1 a 365) |
| 9.16 – 9.19 | Cliente: Productos (`MasterPage` con stock, vencimiento y chips de alerta; diálogo de producto; ficha con lotes, últimos movimientos, salida, ajuste y baja), Entradas (listado con filtros, alta con lista editable de líneas, detalle y anulación con motivo), Movimientos (historial con filtros), lote del inventario en la vacunación y al atender una cita (`VaccineLotFields`), alertas en el inicio, íconos del menú |
| 9.20 | 43 pruebas de aislamiento nuevas (244 en total) y el recorrido `e2e/tests/06-inventory.spec.js` |
| 9.21 | Esta carpeta, ADR-0016 con sus aclaraciones, ADR-0011, invariantes DOM-15 a DOM-19, INV-D26 a INV-D30, `PROJECT_STATE`, plan |

## Desvíos del ADR

Están en ADR-0016, "Aclaraciones de la implementación": sin tabla de líneas (las líneas son los movimientos `ENTRY` con su costo), un producto nunca se elimina, el lote de la vacuna se revisa otra vez al cerrar, los reversos que solo suman no bloquean el producto, y las alertas son un filtro en lugar de pestañas.

## Verificación

- **Servidor:** lint sin avisos; 41 suites y 305 tests unitarios (antes 37 y 268).
- **Aislamiento:** `npm run test:isolation` contra MySQL 8.4, 244 tests (antes 201): listados, detalle, escrituras con ids ajenos y referencias cruzadas de productos, lotes, entradas y movimientos, en las dos direcciones. Sin fugas.
- **Cliente:** lint sin avisos, 36 archivos y 115 tests (antes 32 y 103), build correcto.
- **En vivo por la API** (MySQL 8.4 en docker): entrada de tres líneas y reintento con la misma clave (misma entrada); vacuna con productos que exige el lote, cierre que descuenta, corrección que mueve la dosis y anulación que la devuelve; salida mayor que el stock (409); salida de "1,5"; ajuste sin motivo (400); anular una entrada ya consumida (409); 5 salidas simultáneas sobre 3 disponibles: 3 aceptadas, 2 rechazadas y el lote en 0.
- **Navegador:** el recorrido de Playwright en el CI (`E2E · navegador`) pasa completo, 28 pruebas (antes 22). En su primera corrida encontró que el precio de venta vacío dejaba el diálogo de producto inválido; quedó corregido con su prueba.

## Pendiente

- Lo que el ADR deja en "Brechas identificadas": carga inicial desde Excel, conversión de unidades, proveedores, valorización, kits por atención, avisos por correo o WhatsApp, medicamentos de control.
- Conciliación de DOM-19 (una dosis por vacunación cerrada con lote).
