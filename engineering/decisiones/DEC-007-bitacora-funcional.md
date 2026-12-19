# DEC-007 — Bitácora `tbl_audit_log` escrita desde el service, en la misma transacción

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md)

## Contexto

Las columnas de autoría guardan solo el último cambio: no quedaba qué cambió ni con qué valor anterior.

## Decisión

- **`tbl_audit_log`**: entidad, id del registro, campo, valor anterior, valor nuevo, operación, usuario, IP y fecha con milisegundos.
- **`aud_operation_id`**: todas las filas de una operación comparten un UUID, aunque toque varias tablas.
- **Desde el service, dentro de la misma transacción**, nunca con disparadores.
- `writeAudit(tx, …)` **lanza** si no recibe el `tx`, o si la entidad o la operación no están en `AUDIT_ENTITIES` / `AUDIT_OPERATIONS`.
- `writeAuditEvent` (sin transacción) solo para eventos sin cambio de datos (login fallido).
- **Nunca secretos:** los campos de `SENSITIVE_FIELDS` quedan como `[oculto]`.
- Tablas de unión: una fila por elemento asignado o revocado (`ASIGNAR` / `REVOCAR`).
- `diffFields(before, after, CAMPOS)`: cada service declara explícitamente sus campos auditados.

## Descartado

- **Disparadores:** no conocen al usuario ni la IP, y esconden lógica.
- **Una bitácora por módulo:** una sola tabla permite consultar una operación completa.

## Qué implica

- Un service con información auditable declara sus campos y llama a `writeAudit` dentro de su transacción; agrega su entidad a `AUDIT_ENTITIES`.
- En los tests, el mock de `$transaction` pasa una copia del mock (`fn({ ...prismaMock })`): `writeAudit` rechaza el cliente global.
- Pendiente de infraestructura: usuario de BD con solo `INSERT`/`SELECT` sobre la bitácora.

## Dónde

`common/services/audit.service.js`
