# DEC-037 — Aprovisionamiento automático de la BD en desarrollo

**Tipo:** Vigente · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md) · **Complementa:** [DATABASE_STANDARD](../standards/DATABASE_STANDARD.md), [DEC-035](DEC-035-ci-migraciones-prisma.md)

## Contexto

La plantilla se reutiliza en proyectos nuevos. Arrancar un clon exigía crear la base a mano, aplicar `bdtemplate.sql` y cada migración con el cliente `mysql`, correr el seed y crear el primer usuario. Era el paso que más fallaba y el que más tiempo costaba.

## Decisión

- **En desarrollo, el servidor deja la BD al día al arrancar** (`DB_AUTO_SETUP=true`, valor por defecto fuera de producción): crea la base si no existe (`utf8mb4_0900_ai_ci`), aplica `database/bdtemplate.sql` la primera vez y después las migraciones pendientes en orden numérico, y corre el seed idempotente.
- **Registro de lo aplicado** en `tbl_schema_migrations` (nombre y SHA-256 del contenido con fin de línea normalizado). Una migración ya aplicada cuyo contenido cambió **detiene el arranque**: una migración aplicada no se edita, se corrige con otra.
- Una base con tablas que el aprovisionamiento no registró **detiene el arranque**: no se toca una BD ajena.
- **`server/.env` se crea solo** desde `.env.template` en el primer arranque de desarrollo, con `JWT_SECRET` y `SEED_ADMIN_PASSWORD` generados al azar. Nunca hay un secreto por defecto en el código ([ADR-0001](../adr/0001-seguridad-autenticacion.md), decisión 6). Lo único que se edita a mano es `DATABASE_URL`.
- **El primer usuario** lo crea el seed solo si `tbl_users` está vacía, con `SEED_ADMIN_*`.
- **En producción no corre**: allí las migraciones se aplican con respaldo previo ([`STACK.md`](../STACK.md), "Despliegue"). `npm run db:setup` hace lo mismo a mano en cualquier entorno, y el CI lo usa para armar su BD.
- **Excepción declarada a [DEC-001](DEC-001-prisma-acceso-unico.md):** `src/bootstrap/dbProvision.js` usa el driver `mariadb` directo, porque ejecuta scripts DDL de varias sentencias antes de que exista el esquema que Prisma necesita. No es acceso a datos de negocio; el test de arquitectura lo permite solo en ese archivo.

## Descartado

- **`prisma migrate`:** el esquema se mantiene por introspección y SQL numerado ([DATABASE_STANDARD](../standards/DATABASE_STANDARD.md), regla 2).
- **Docker Compose obligatorio:** no todos los equipos lo tienen; se puede agregar como opción.
- **Aplicar migraciones solo en producción también:** sin respaldo previo ni ventana, un fallo a medias deja la base de producción en un estado desconocido.

## Qué implica

- `tbl_schema_migrations` aparece en `schema.prisma` (la crea el aprovisionamiento, no `bdtemplate.sql`).
- Un clon nuevo: `npm install` y `npm run dev` en `server/` y en `client/`, con `DATABASE_URL` apuntando a un MySQL 8+ alcanzable.
- MySQL 8+ sin TLS necesita `?allowPublicKeyRetrieval=true` en `DATABASE_URL` (autenticación `caching_sha2_password`); en producción, preferir `?ssl=true`.

## Dónde

`server/src/bootstrap/loadEnv.js` · `server/src/bootstrap/dbProvision.js` · `server/scripts/dbSetup.js` · `server/prisma/seed.js` · `server/server.js`
