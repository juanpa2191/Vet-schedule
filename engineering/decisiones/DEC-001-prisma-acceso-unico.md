# DEC-001 — Prisma es el único acceso a la base de datos

**Tipo:** Obligatoria · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md)

## Contexto

Un backend con SQL armado a mano (`mysql2`) tuvo inyección SQL real, y una función de consulta que tomaba una conexión nueva del pool si se omitía el parámetro: una escritura que debía ir dentro de una transacción se confirmaba por su cuenta.

## Decisión

- **Prisma** con el adapter `@prisma/adapter-mariadb` (`common/configs/prismaClient.js`, singleton) es la única vía a la BD.
- No existe pool propio, `executeQuery` ni `getConnection`. Toda conexión sale de `DATABASE_URL`.
- Cuando haga falta SQL, `$queryRaw` con plantilla (parametriza). Nunca `$queryRawUnsafe` con valores de la petición.
- `schema.prisma` se mantiene por introspección (`prisma db pull`); la estructura cambia con migraciones SQL.

## Descartado

- **mysql2 para consultas "complejas":** Prisma cubre filtros dinámicos e `IN (...)` parametrizados.

## Qué implica

- Prohibido importar `mysql2` o crear otro pool. Un test de arquitectura recorre `src/` y falla si alguien lo hace.

## Dónde

`server/src/common/configs/prismaClient.js` · `server/prisma/schema.prisma` · `test/common/services/transaction.service.test.js`
