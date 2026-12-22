# DEC-045 — Alcance de clínica central en Prisma, que falla cerrado

**Fecha:** 2026-12-22 · **Tipo:** Obligatoria · **ADR:** [0015](../adr/0015-multiClinic.md)

## Contexto

Con varias clínicas en la misma base (ADR-0015), un filtro de clínica olvidado en un service mostraría datos de otra veterinaria. Hasta ahora cada service sumaba `cli_id` a mano y un guardián solo buscaba el texto `cli_id` en los archivos.

## Decisión

- **Contexto por petición:** `verifyToken` abre `runInClinicScope(req.user.cliId, next)` (`common/services/clinicScope.service.js`, `AsyncLocalStorage`). La clínica sale de la sesión en BD, como la identidad en [DEC-005](DEC-005-identidad-desde-sesion.md); el cliente nunca la envía.
- **Extensión de Prisma:** el cliente de `configs/prismaClient.js` se extiende con `clinicScopeExtension`. Para cada modelo de `CLINIC_SCOPED_MODELS` (los que tienen `cli_id`: clínica, usuarios, perfiles, propietarios, mascotas, registros clínicos, citas, vacunas, fórmulas):
  - lecturas, `update`, `upsert` y `delete` (también `findUnique`) reciben `cli_id` del contexto en un `AND` de primer nivel;
  - `create` y `createMany` reciben `cli_id` del contexto; uno distinto lanza `ClinicScopeError`; un `update` que cambie `cli_id` también.
- **Falla cerrado:** sin contexto, la consulta lanza. `runWithoutClinicScope(fn)` solo se permite en el área `platform`, en el login (aún no sabe la clínica) y en el arranque (`prisma/seed.js`).
- **Sin consultas en crudo en los módulos**, salvo el tema del usuario (por el id de la sesión) y el health check. `withLockedTransaction` bloquea por id en crudo; el service valida el alcance después.
- **Los filtros manuales se quedan** como segunda barrera; fuera del alcance se sigue respondiendo 404.
- **Tabla nueva con `cli_id`:** entra en `CLINIC_SCOPED_MODELS` en el mismo cambio, y sus índices empiezan por `cli_id`.

## Descartado

- **Solo los filtros manuales con un guardián mejor:** un guardián por texto no ve una consulta concreta sin filtro.
- **Vistas o usuarios de BD por clínica:** MySQL no tiene seguridad por filas; mantener vistas por cliente no escala.

## Qué implica

- Un proceso sin petición (tarea programada, cola) abre el contexto de la clínica que procesa con `runInClinicScope`.
- Los hijos sin `cli_id` (ítems, historiales, exámenes) se leen a través de su raíz, que sí queda filtrada.
- `test/common/services/clinicScope.guard.test.js` compara `CLINIC_SCOPED_MODELS` con `schema.prisma` y vigila `runWithoutClinicScope` y las consultas en crudo. `test/isolation/` prueba con dos clínicas contra MySQL ([TESTING_STANDARD](../standards/TESTING_STANDARD.md)).

## Dónde

`common/services/clinicScope.service.js` · `common/configs/prismaClient.js` · `common/middlewares/authjwt.middleware.js` · `test/common/services/clinicScope.guard.test.js` · `test/isolation/`
