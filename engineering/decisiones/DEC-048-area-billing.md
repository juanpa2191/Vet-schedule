# DEC-048 — Área `billing` para la caja y la facturación

**Fecha:** 2026-12-23 · **Tipo:** Obligatoria · **ADR:** [0017](../adr/0017-billing.md)

## Contexto

La caja (turnos, ventas, pagos, notas crédito, numeraciones y documentos electrónicos) no es un catálogo (`admin/`), ni atención veterinaria (`clinical/`), ni inventario (`inventory/`): mueve dinero, numera documentos fiscales y habla con un proveedor externo. Juan aprobó el área con ADR-0017 el 2026-12-23 ("Aprobar así").

## Decisión

- **Área `billing`:** servidor en `server/src/modules/billing/<módulo>/`, prefijo `/api/billing/`, pantallas en `client/src/views/billing/<módulo>/`. Módulos: `billing/billingSettings` (datos fiscales, modo, proveedor y numeraciones), `billing/cashSessions` (turnos y arqueo), `billing/sales` (ventas y cobro), `billing/creditNotes` (notas crédito) y `billing/electronicDocuments` (envío al proveedor, reintento y avisos).
- **Catálogos en `admin/`:** `admin/services` (servicios cobrables de la clínica) y `admin/municipalities` (municipios DANE, globales, que mantiene la plataforma) siguen el patrón de catálogo ([DEC-020](DEC-020-patron-maestro-servidor.md)).
- **Datos de la clínica de la sesión:** las tablas con `cli_id` están en `CLINIC_SCOPED_MODELS` ([DEC-045](DEC-045-alcance-clinica-central.md)); las líneas de venta y de nota crédito llevan `cli_id` para sus FK compuestas. Un id de otra clínica responde 404.
- **Una venta pagada no se edita:** se corrige con una nota crédito; los documentos se numeran bajo el bloqueo `RESOLUCION_FACTURACION` dentro de la transacción que los emite ([ADR-0004](../adr/0004-integridad-transaccional.md)).
- **Ningún efecto externo dentro de una transacción:** el envío al proveedor va después del commit, con reintento por la tarea programada `billing-retry` (`server/src/cron/`), que es el único código fuera de `platform` que lista clínicas sin alcance.
- **Permisos 500–549** (`admin.services.*`, `admin.municipalities.*`, `billing.*`) y páginas 500 (grupo Caja), 501, 502, 506, 510 y 540 ([DEC-043](DEC-043-nombres-dominio-veterinaria.md)).
- **Importes como texto decimal** con `money.utils.js` y `Prisma.Decimal`, nunca con `Number` ([DEC-024](DEC-024-aritmetica-monetaria.md)); credenciales del proveedor cifradas con `secrets.utils.js`.

## Descartado

- **Meter la caja en `inventory/`:** una venta de solo servicios no toca el inventario, y la venta descuenta stock como cualquier otro módulo (CROSS_MODULE_OPERATION).
- **Un área por documento (`invoices/`, `cash/`):** los cinco módulos comparten turno, venta y numeración; separarlos en áreas no aporta permisos ni límites distintos.

## Dónde

`server/src/modules/billing/` · `server/src/modules/admin/services/` · `server/src/modules/admin/municipalities/` · `server/src/cron/` · `database/migrations/0029_billing.sql` · `0030_seed_billing.sql` · `client/src/views/billing/`
