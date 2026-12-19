# DEC-019 — Los catálogos van al final de `LOCK_ORDER`

**Tipo:** Obligatoria · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md)

## Decisión

- Los catálogos van **después de todas las entidades del dominio, de los documentos y de seguridad**, en `LOCK_ORDER` y en `LOCKABLE`. Solo la configuración (reglas de negocio guardadas en BD, que ningún registro referencia) va después.
- Una operación que **asigna** un catálogo bloquea primero su agregado y después el catálogo, en el mismo `withLockedTransaction`, y verifica con el catálogo bloqueado que existe y está activo (o que es el que el registro ya tenía): `assertAssignable(tx, id, currentId)`.
- **Eliminar** un catálogo bloquea solo el catálogo y cuenta quién lo usa. Como la asignación también lo bloquea, no queda un registro apuntando a un catálogo recién eliminado.
- Nombre de la entidad en mayúsculas, como las existentes (`PERFIL`, `USUARIO`, `TIPO_IDENTIFICACION`).

## Descartado

- **Catálogos antes del dominio:** una operación que toma primero su agregado y después el catálogo violaría el orden.

## Qué implica

- Cada catálogo nuevo agrega su entidad al final de `LOCK_ORDER` (antes de la configuración) y su tabla a `LOCKABLE`.
