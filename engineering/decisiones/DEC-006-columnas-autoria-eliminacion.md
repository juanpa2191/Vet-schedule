# DEC-006 — Seis columnas de autoría con FK y eliminación lógica con evidencia

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md)

## Contexto

`*_create_by` y `*_update_by` sin FK apuntaban a usuarios inexistentes; quién eliminaba quedaba en `*_update_by` y la siguiente edición lo pisaba.

## Decisión

- **Seis columnas** en toda tabla de negocio: `<pre>_create_by/_at`, `<pre>_update_by/_at`, `<pre>_delete_by/_at`.
- Los tres `*_by` con **FK a `tbl_users.use_id`**, admitiendo `NULL` (el primer usuario no tiene creador; acciones sin sesión).
- **Eliminación lógica** con el estado `DELETED`, que es lo único que decide si un registro se ve. Al eliminar se llenan `*_delete_by` y `*_delete_at`.
- **No se elimina lo ya eliminado:** 404, para no pisar la evidencia.
- **Reactivar** limpia las columnas de eliminación; la historia queda en la bitácora.

## Descartado

- **Columnas de autoría en tablas de unión:** se auditan en la bitácora ([DEC-007](DEC-007-bitacora-funcional.md)).
- **Borrado físico de registros de negocio.**

## Qué implica

- Toda tabla nueva de negocio nace con las seis columnas y sus FK ([`DATABASE_STANDARD`](../standards/DATABASE_STANDARD.md)).
- En Prisma, las relaciones de autoría se renombran a mano después de cada `db pull`.
