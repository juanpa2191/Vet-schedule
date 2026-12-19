# Invariantes de datos

Reglas del esquema. Detalle en [`../standards/DATABASE_STANDARD.md`](../standards/DATABASE_STANDARD.md).

| ID | Invariante | Estado de referencia | Mecanismo | Fuente |
| --- | --- | --- | --- | --- |
| DAT-01 | Todo `*_create_by`, `*_update_by` y `*_delete_by` apunta a un usuario existente o es `NULL` | APLICADA | FK a `tbl_users.use_id` en toda tabla de negocio | DEC-006 |
| DAT-02 | El estado `DELETED` es lo único que decide que un registro no se ve | APLICADA | Filtro de eliminados en los listados y en `paginate` | DEC-006 |
| DAT-03 | Un registro eliminado tiene `*_delete_by` y `*_delete_at`; uno visible no los tiene | APLICADA | Services de eliminación y reactivación, con tests | DEC-006 |
| DAT-04 | Un registro ya eliminado no se vuelve a eliminar (404) | APLICADA | Service bajo bloqueo | DEC-006 |
| DAT-05 | Los registros de negocio no se borran físicamente | CONVENCIÓN | Revisión | ADR-0002 |
| DAT-06 | Cada tabla tiene un prefijo propio y único | CONVENCIÓN | Revisión al crear la tabla | DEC-010 |
| DAT-07 | `per_id` y `pag_id` no cambian ni se reutilizan | CONVENCIÓN | Revisión; los retirados se listan en `permissions.constants.js` | ADR-0003 |
| DAT-08 | Una clave de idempotencia aparece como máximo una vez por tabla | APLICADA | `UNIQUE uq_<tabla>_idempotency_key` | DEC-016 |
| DAT-09 | Las relaciones N:M viven en tablas puente, nunca en CSV | APLICADA | Tablas puente | `anti-patterns/DATABASE.md` |
| DAT-10 | Toda unicidad del dominio tiene respaldo en la BD (`UNIQUE`, sobre columna generada si excluye eliminados) | APLICADA | `UNIQUE` + mensaje en `<módulo>.uniques.js`, con test que los cruza | ADR-0004, DEC-036 |
| DAT-11 | Los ids de los estados de visibilidad coinciden entre la BD y el código | APLICADA | `verifyStatusCatalog` al arrancar: si no coinciden, el servidor no arranca | DEC-025 |
| DAT-12 | Las migraciones aplicadas sobre una BD vacía producen exactamente lo que describe `schema.prisma` | APLICADA | Job de BD del CI | DEC-035 |
| DAT-13 | Ningún importe se guarda en `FLOAT`/`DOUBLE` | CONVENCIÓN | Revisión | DEC-024 |
