# DEC-012 — Transacciones con utilidad única, `REPEATABLE READ` y protocolo de bloqueo

**Tipo:** Obligatoria · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md)

## Contexto

Sin `SELECT … FOR UPDATE` ni aislamiento declarado había carreras reales: eliminar un perfil mientras otra petición lo asignaba, dos cambios de contraseña que se pisaban, bitácora con "valor anterior" viejo. Una espera de bloqueo agotada respondía 500.

## Decisión

- **Toda transacción** se abre con `withTransaction` o `withLockedTransaction` (`common/services/transaction.service.js`). Prohibido `prisma.$transaction` directo.
- **`REPEATABLE READ` declarado** en cada transacción, no heredado del servidor.
- **Protocolo de bloqueo**, aplicado por la utilidad:
  1. `SELECT … FOR UPDATE` como **primera sentencia**, antes de cualquier lectura.
  2. **Orden fijo entre entidades** (`LOCK_ORDER`).
  3. **Id ascendente** dentro de cada entidad (los UUID, en orden de texto: [DEC-044](DEC-044-uuid-todas-las-tablas.md)).

  El service declara qué bloquear: `withLockedTransaction({ ENTIDAD: [7, 3] }, fn)`. La utilidad ordena, bloquea y después entrega el `tx` (y `locked`, con lo bloqueado).
- **Espera de bloqueo de 3 s** (`SET innodb_lock_wait_timeout`), por debajo del límite de transacción de Prisma. Espera agotada → **503**; interbloqueo → **409**.
- **Nada lento ni externo** con el bloqueo tomado.
- Si la operación falla, se revierte y **se propaga el error original** aunque el rollback falle.

## Descartado

- **Bloqueo optimista con versión:** exige reintentos que no existen.
- **`SERIALIZABLE`:** multiplica los interbloqueos.
- **Espera de bloqueo en la URL de conexión:** el adapter la recodifica y rompe la sentencia.

## Qué implica

- Tabla nueva que sea raíz de un agregado: se registra en `LOCKABLE` (tabla y columna id) y en su posición de `LOCK_ORDER`.
- En los tests, el mock de Prisma incluye `...transactionRawMocks()`.

## Dónde

`common/services/transaction.service.js` · `common/middlewares/error.middleware.js` · `test/helpers/transaction.mock.js`
