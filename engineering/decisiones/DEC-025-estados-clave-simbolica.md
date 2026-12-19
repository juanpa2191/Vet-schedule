# DEC-025 — Estados de visibilidad con clave simbólica y constantes únicas, verificados al arrancar

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md)

## Contexto

`tbl_status` (activo, inactivo, eliminado) se sembraba con ids fijos y el número del estado estaba escrito a mano en decenas de líneas del servidor y del cliente, con copias locales de las constantes.

## Decisión

- **`tbl_status.sta_key`** (`ACTIVE`, `INACTIVE`, `DELETED`), `NOT NULL` y `UNIQUE`.
- **Una sola fuente en el código:** servidor `common/constants/status.constants.js` (`STATUS_IDS`, `ACTIVE_STATUS`, `INACTIVE_STATUS`, `DELETED_STATUS`, `EDITABLE_STATUS_VALUES`); cliente `STATUS` en `utils/constants.js`. Ninguna consulta, validador ni pantalla escribe el número.
- **Las consultas filtran por id** (la constante lleva clave e id): comparar por clave exigiría un join en todos los listados.
- **El servidor verifica el catálogo al arrancar** (`verifyStatusCatalog`): si una clave falta o tiene otro id, registra la diferencia y sale con código 1. Así los ids no pueden diferir entre entornos sin que se note.
- **`tbl_status` es solo visibilidad y eliminación lógica.** Un ciclo de vida de negocio va en su propia columna ([`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md)).
- `EDITABLE_STATUS_VALUES` (activo, inactivo) es lo único que acepta un `save`: eliminar va solo por su endpoint.

## Descartado

- **Resolver los ids desde la BD al arrancar sin tenerlos en el código:** obliga a esperar una carga asíncrona antes de cualquier consulta.

## Qué implica

- Un estado de visibilidad nuevo es una migración con su clave y la entrada en las dos tablas de constantes; un test cruza la del servidor con la migración y el seed.
