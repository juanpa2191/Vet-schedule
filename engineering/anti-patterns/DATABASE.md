# Anti-patrones de base de datos

Evidencia en [`SECURITY.md`](SECURITY.md) salvo que se indique otra fuente.

| No hacer | Por qué | Evidencia |
| --- | --- | --- |
| Listas en una columna CSV | Se lee con `FIND_IN_SET` o se interpola; no tiene integridad | Páginas por usuario guardadas como CSV, leídas con `FIND_IN_SET` e interpoladas en SQL; reemplazadas por una tabla puente |
| Columnas de autoría sin FK | Pueden apuntar a usuarios que no existen | DEC-006 |
| Guardar quién eliminó en `*_update_by` | La siguiente edición lo pisa | DEC-006 |
| Borrado físico de registros de negocio | Se pierde la evidencia | ADR-0002 |
| Reutilizar un prefijo de tabla | Columnas ambiguas entre tablas | DEC-010 (dos tablas que empiezan igual terminan compartiendo prefijo) |
| `_created_at` en vez de `_create_at` | Sufijos inconsistentes | DEC-010 |
| Sesión MySQL en `SYSTEM` | Fechas desfasadas 5 horas entre lo escrito y lo leído | DEC-009 |
| Unicidad solo en el código | Dos creaciones simultáneas pasan el control | ADR-0004 (nombre de perfil duplicado por dos creaciones simultáneas) |
| Declarar en `schema.prisma` una relación que no tiene FK en la BD | El modelo miente sobre la integridad | `DATABASE_STANDARD` |
| Editar `bdtemplate.sql` o una migración ya aplicada | Las instalaciones existentes nunca reciben el cambio | `DATABASE_STANDARD` |
| Renumerar o reutilizar `per_id` / `pag_id` | Rompe permisos ya asignados | `DATABASE_STANDARD` |
| `FLOAT`/`DOUBLE` para dinero | Errores de redondeo en saldos que deben cerrar exacto | DEC-024 |
| `UPDATE` o `DELETE` sobre `tbl_audit_log`, o disparadores que escriban en ella | La bitácora es de solo escritura desde el service | ADR-0002 |
| Semillas solo en SQL o solo en `seed.js` | Una instalación nueva o una BD existente queda sin el dato | `DATABASE_STANDARD` |
