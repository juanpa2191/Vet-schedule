# DEC-010 — Prefijo único por tabla y sufijos fijos de autoría

**Tipo:** Obligatoria · Base · **ADR:** [0002](../adr/0002-auditoria-trazabilidad.md)

## Decisión

- Tablas `tbl_<plural en inglés, snake_case>`.
- **Cada tabla tiene un prefijo propio de tres letras**, y todas sus columnas lo llevan (`tbl_users` → `use_*`, `tbl_profiles` → `pro_*`). Antes de crear una tabla se verifica que el prefijo esté libre; si el natural está tomado, se elige otro.
- **Sufijos fijos:** `<pre>_create_by`, `<pre>_create_at`, `<pre>_update_by`, `<pre>_update_at`, `<pre>_delete_by`, `<pre>_delete_at`. Nunca `_created_at`.
- Índices `idx_<tabla>_<propósito>`, únicos `uq_<tabla>_<propósito>`, checks `ck_<tabla>_<propósito>`.

## Qué implica

- El id en la API es `<pre>Id` en camelCase (`useId`, `proId`).
