# DEC-047 — Área `inventory` para el inventario de la clínica

**Fecha:** 2026-12-23 · **Tipo:** Obligatoria · **ADR:** [0016](../adr/0016-inventory.md)

## Contexto

El inventario (productos, lotes, entradas, salidas, ajustes y bajas) no es un catálogo (`admin/`) ni atención veterinaria (`clinical/`): tiene saldos, movimientos inmutables y bloqueos propios. Juan aprobó el área con ADR-0016 el 2026-12-23 ("Aprobar así").

## Decisión

- **Área `inventory`:** servidor en `server/src/modules/inventory/<módulo>/`, prefijo `/api/inventory/`, pantallas en `client/src/views/inventory/<módulo>/`. Módulos: `inventory/products` (productos con su stock y alertas) e `inventory/stockMovements` (entradas, salidas, ajustes, bajas e historial).
- **Datos de la clínica de la sesión:** las tres tablas con `cli_id` están en `CLINIC_SCOPED_MODELS` ([DEC-045](DEC-045-alcance-clinica-central.md)); un id de otra clínica responde 404.
- **Saldo calculado, nunca guardado:** el stock de un lote es la suma de sus movimientos con signo y se valida bajo el bloqueo `PRODUCTO` ([ADR-0004](../adr/0004-integridad-transaccional.md)). Ningún movimiento se edita ni se borra: se compensa con otro.
- **Permisos 400–419** (`inventory.*`) y páginas 400 (grupo), 401, 410 y 411 ([DEC-043](DEC-043-nombres-dominio-veterinaria.md)).
- **Cantidades e importes como texto decimal** con `Prisma.Decimal`, nunca con `Number` ([DEC-024](DEC-024-aritmetica-monetaria.md)).

## Descartado

- **Usar `admin/`:** los productos tienen stock, lotes y movimientos; un catálogo (`defineMaster`) no tiene saldos ni bloqueos de operación.
- **Usar `clinical/`:** el inventario también recibe compras y consumos internos que no tocan a ningún paciente.

## Dónde

`server/src/modules/inventory/` · `database/migrations/0027_inventory.sql` · `0028_seed_inventory_permissions.sql` · `client/src/views/inventory/`
