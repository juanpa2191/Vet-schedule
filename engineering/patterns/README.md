# Patrones

Cómo se resuelve cada tipo de problema, con el código de referencia donde existe. Un estándar dice qué es obligatorio; un patrón muestra cómo se cumple.

| Patrón | Nivel ([`MODULE_STANDARD`](../standards/MODULE_STANDARD.md)) | Referencia en el código |
| --- | --- | --- |
| [`SIMPLE_CRUD.md`](SIMPLE_CRUD.md) | 1 | `security/profiles` (sin hijos); catálogos con `defineMaster` |
| [`COMPLEX_CRUD.md`](COMPLEX_CRUD.md) | 2 | `security/profiles` (páginas), `security/users` |
| [`STATE_MACHINE.md`](STATE_MACHINE.md) | 3 | El primer workflow del proyecto |
| [`TRANSACTIONAL_WORKFLOW.md`](TRANSACTIONAL_WORKFLOW.md) | 1–4 | `transaction.service.js`, `saveUser` |
| [`CROSS_MODULE_OPERATION.md`](CROSS_MODULE_OPERATION.md) | 4 | Catálogo de operaciones críticas del dominio |
| [`ASYNC_OPERATION.md`](ASYNC_OPERATION.md) | Transversal | Sockets, correo de recuperación, cron |
| [`LIST_EXPORT.md`](LIST_EXPORT.md) | Transversal | `export.service.js` |

Al adoptar la plantilla, cada patrón se marca **CONFIRMADO** cuando el proyecto tiene una implementación real que lo sigue, y se anota esa referencia en esta tabla. Mientras no la tenga, es **OBJETIVO**, y la primera implementación lo completa con el código real.
