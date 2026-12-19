# DEC-036 — Cada índice `UNIQUE` declara el mensaje de su duplicado

**Tipo:** Obligatoria · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md)

## Contexto

Un duplicado detectado por la BD (`P2002` / `ER_DUP_ENTRY`) respondía un 409 genérico ("intento de duplicar un valor único") que no decía qué dato se repetía, y el texto de MySQL trae el valor, la tabla y el índice, que no deben llegar al cliente.

## Decisión

- `error.middleware.js` toma el **nombre del índice violado** (`uniqueConstraintName` en `dbErrors.utils.js`, desde la forma real que entrega el adapter) y responde el mensaje declarado para ese índice.
- **Cada módulo declara los `UNIQUE` de sus tablas** en `<módulo>.uniques.js`, con `defineUniques` (`common/constants/uniqueConstraints.constants.js`):
  - `messages`: índices que protegen un dato que el usuario escribe, con el mensaje que verá ("Ya existe un usuario con ese correo.").
  - `internal`: índices internos (idempotencia, sesiones, catálogos sembrados), con el mensaje genérico.
- Los índices de tablas sin módulo (estados, control de migraciones) van en `CORE_UNIQUES`.
- `modules/main.uniques.js` reúne todo, como `main.routes.js` reúne las rutas, y `app.js` se lo pasa a `createErrorMiddleware`: `common/` no importa módulos. Un índice declarado en dos lugares detiene el arranque.
- **Todo `UNIQUE` nuevo se declara.** Un test cruza las declaraciones con los `UNIQUE` de `database/` en los dos sentidos y otro falla si un `<módulo>.uniques.js` no está registrado en `main.uniques.js`.
- Un duplicado que la regla de negocio quiera resolver de otra forma (devolver el registro existente para ofrecer usarlo) lo detecta el service y lanza su propio 409 con `err.data`.

## Qué implica

- La carrera que pasa el control del service llega como `P2002` y igual responde un mensaje claro.
