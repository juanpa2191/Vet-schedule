# ADR-0017 · Alta de la caja y la facturación — reporte de implementación

**Fecha:** 2026-12-23 · **Pedido:** Juan aprobó el ADR con sus quince valores ("Aprobar así") y pidió implementar la fase 10 en `main` con el proveedor DIAN simulado, con el CI y el recorrido en navegador en verde ("Sí, impleméntala"). El proveedor real y quién lo paga siguen abiertos.

## Implementado

| Fichas del plan | Qué quedó |
| --- | --- |
| 10.1 | [DEC-048](../../../decisiones/DEC-048-area-billing.md) (área `billing`), registrada en `MODULE_STANDARD`; DEC-043 con los prefijos `svc`, `mun`, `bst`, `irs`, `csh`, `cmv`, `sal`, `sln`, `spy`, `cnt`, `cnl`, `edc`, los rangos 500–549 y el `LOCK_ORDER`; ADR-0004 al día |
| 10.2 – 10.5 | `0029_billing.sql`: municipios, datos fiscales del propietario (tipo de persona y municipio), IVA del producto, servicios, configuración de facturación, numeraciones, turnos y movimientos de caja, ventas, líneas, pagos, notas crédito y sus líneas, documentos electrónicos y los tipos `SALE` y `SALE_RETURN` del inventario, con `CHECK`, `UNIQUE` y FK compuestas por clínica. `0030_seed_billing.sql`: 37 municipios, grupo Caja, páginas, permisos 500–541 y la matriz del ADR para los perfiles base de todas las clínicas. `db pull` |
| 10.6 | `money.utils.js` (DEC-024: redondeo único, IVA incluido, proporciones) y `secrets.utils.js` (AES-256-GCM con `BILLING_SECRETS_KEY`, que el arranque genera en `server/.env`) |
| 10.7 – 10.8 | `admin/services` y `admin/municipalities` con `defineMaster`; tipos de campo nuevos `money` y `code` en el patrón de catálogos (servidor y `MasterDialog`) |
| 10.9 – 10.11 | `billing/billingSettings`: datos fiscales, modo (recibo interno o factura electrónica, con todas las condiciones para pasar), credenciales cifradas, prueba de conexión, numeraciones con avisos de rango y vigencia |
| 10.12 – 10.14 | `billing/cashSessions`: abrir con base, ingresos y egresos con motivo, cerrar con arqueo (propio, o ajeno con motivo para quien administra la caja), historial y PDF del cierre |
| 10.15 – 10.19 | `billing/sales`: borrador con precio e IVA del catálogo (cambiar el precio o descontar pide permiso), atenciones por cobrar de los últimos 30 días, editar y descartar, cobrar con varios medios bajo `TURNO_CAJA → VENTA → PRODUCTO → RESOLUCION_FACTURACION` (recalcula con el IVA vigente, descuenta el inventario por lote FEFO, numera, registra pagos y cambio, deja la factura `PENDING`), recibo en PDF |
| 10.20 – 10.21 | `billing/creditNotes`: devolución o anulación (unidades, con regreso opcional al lote) y descuento o ajuste (valor), sin acreditar más de lo cobrado por línea; devolución en efectivo desde el turno abierto; la factura debe estar aceptada antes de su nota |
| 10.22 – 10.24 | `billing/electronicDocuments`: proveedor simulado detrás de un adaptador, envío después del commit con reclamo bajo bloqueo, reenvío manual, avisos, y la tarea programada `billing-retry` (`node-cron`, cada 10 minutos, fuera de desarrollo y pruebas) |
| 10.25 | **Pendiente:** adaptador del proveedor real, cuando Juan lo elija |
| 10.26 – 10.30 | Cliente: Servicios y Municipios (`MasterPage`), Caja (mi turno, ingresos y egresos, cierre con arqueo, historial), Ventas (borrador con atenciones sugeridas, cobro con varios medios y cambio, detalle, recibo, nota crédito, reenvío, descartar), Facturación (datos fiscales, modo, credenciales, prueba, numeraciones), IVA del producto, datos para facturar del propietario, botón "Cobrar" en la ficha de la mascota, etiquetas de venta en el historial del inventario |
| 10.31 | 53 pruebas de aislamiento nuevas (297 en total) y el recorrido `e2e/tests/07-billing.spec.js` |
| 10.32 | Esta carpeta, ADR-0017 con sus aclaraciones, invariantes DOM-20 a DOM-26 e INV-D31 a INV-D36, `ARCHITECTURE` (procesos automáticos e integraciones), `REUSE_CATALOG`, `PROJECT_STATE`, plan, deuda |

## Desvíos del ADR

Están en ADR-0017, "Aclaraciones de la implementación": `cli_id` en las líneas, numeraciones internas `RC` y `NC` como resoluciones, notas crédito en su propio módulo, proveedor simulado controlado por las credenciales, lote elegido al cobrar, vacuna cobrada sin doble descuento, semilla parcial de municipios y `runWithoutClinicScope` en `src/cron/`.

## Verificación

- **Servidor:** lint sin errores; 46 suites y 337 tests unitarios (antes 41 y 305), con el guardián de punto flotante, el de `UNIQUE` declarados, el de alcance de clínica y el del catálogo de reutilizables.
- **Aislamiento:** `npm run test:isolation` contra MySQL 8.4, 297 tests (antes 244): listados, detalle, escrituras con ids ajenos y referencias cruzadas de servicios, ventas, líneas, lotes, atenciones, turnos y notas crédito, en las dos direcciones. Sin fugas.
- **Cliente:** lint sin errores, 37 archivos y 116 tests (antes 36 y 115), build correcto.
- **En vivo por la API** (MySQL 8.4 en docker): cobrar sin turno (409), pagos insuficientes (400), cobro en efectivo con cambio y reintento con la misma clave (misma venta), editar una venta pagada (409), 4 cobros simultáneos de un producto con 2 en stock (2 aceptados con números consecutivos, 2 rechazados con lo disponible), nota crédito de devolución con regreso al inventario y acreditar dos veces (400), efectivo esperado del turno, configuración electrónica con resoluciones y prueba de conexión, cobro a un propietario sin municipio (409), factura con el proveedor simulado aceptada con CUFE, nota crédito electrónica.
- **Navegador:** recorrido de Playwright en el CI (`E2E · navegador`), 34 pruebas en verde (antes 28), con capturas de cada pantalla de la caja.

## Pendiente

- Decisiones de Juan A, B y C (proveedor, modelo comercial, cuentas) y el adaptador real (10.25).
- Lista DANE completa de municipios; volver al recibo interno desde la plataforma; búsqueda del selector de municipios por la API de catálogos (hoy usa el listado).
- Lo que el ADR deja en "Brechas identificadas".
