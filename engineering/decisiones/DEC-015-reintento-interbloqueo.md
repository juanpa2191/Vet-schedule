# DEC-015 — Reintento acotado del interbloqueo, solo en operaciones idempotentes

**Tipo:** Obligatoria · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md) · **Complementa:** [DEC-012](DEC-012-transacciones-bloqueos.md)

## Contexto

Con bloqueos, los interbloqueos y las esperas pasan a ser esperables. Al probar con un interbloqueo **real** contra MySQL, el error no traía la forma documentada: llega como `P2010` con `cause.kind: "TransactionWriteConflict"` y `cause.originalCode: "1213"`. La primera versión no lo reconocía y habría respondido 500.

## Decisión

- **Reintento opt-in:** `withTransaction(fn, { idempotent: true })` o `withLockedTransaction(locks, fn, { idempotent: true })`. Solo así, un interbloqueo se reintenta **hasta 2 veces**, con espera corta y aleatoria, repitiendo la transacción completa (bloqueos incluidos), y queda en el log como `warn`.
- **Qué es idempotente:** una operación que **fija un estado final** (editar un registro, reemplazar un conjunto de permisos). Repetirla completa deja el mismo resultado.
- **No se reintenta:** crear, eliminar, contadores, consumo de códigos, sesiones.
- **Espera agotada (1205):** nunca se reintenta; responde **503**.
- **Interbloqueo que persiste**, o en una operación no idempotente: **409**.
- **Una sola clasificación** de errores (`dbErrors.utils.js`: `isDeadlock`, `isLockWaitTimeout`), usada por la utilidad y por el middleware, para que no discrepen.

## Descartado

- **Reintentar todo interbloqueo:** un reintento de una creación sin clave es indistinguible de un doble clic.
- **Reintentar la espera agotada:** convierte 3 s en 9 s con la conexión retenida.
- **Reconocer los errores por la forma documentada sin probarla:** fue exactamente lo que falló.

## Qué implica

- Al escribir un service, se decide explícitamente si la operación es idempotente. Ante la duda, **no**.
- Los fixtures de errores en los tests son las formas capturadas contra la BD real (`test/helpers/dbErrors.fixtures.js`).

## Dónde

`common/services/transaction.service.js` · `common/utils/dbErrors.utils.js` · `common/middlewares/error.middleware.js`
