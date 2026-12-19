# DEC-016 — Idempotencia por clave en creación y transición

**Tipo:** Obligatoria · Base · **ADR:** [0004](../adr/0004-integridad-transaccional.md)

## Contexto

Un doble clic, un reenvío o el reintento automático del cliente tras renovar la sesión ejecutaban dos veces la creación.

## Decisión

- **El cliente genera una clave** (UUID) **al abrir el formulario** y la envía en el encabezado **`Idempotency-Key`** en cada intento de guardar ese formulario. Formulario nuevo, clave nueva.
- **La clave se guarda en la propia entidad** creada: `<pre>_idempotency_key char(36)` `UNIQUE` y `<pre>_idempotency_hash char(64)` (SHA-256 del contenido, **sin contraseñas**).
- **Reglas** (`runIdempotent`, `common/services/idempotency.service.js`):

  | Situación | Respuesta |
  | --- | --- |
  | Clave nueva | Se ejecuta y la clave queda en la fila creada |
  | Misma clave, mismo contenido, mismo autor | La **misma respuesta** que la original, sin ejecutar nada |
  | Misma clave con otro contenido, o de otro autor | **422**, sin revelar la entidad ajena |
  | Dos peticiones con la misma clave a la vez | Solo una confirma; la otra, ante cualquier error, busca la clave y devuelve el resultado de la ganadora |

- **La clave se busca antes que todo**, incluido el control de duplicados; si no, el reintento de una creación exitosa respondería "ya existe".
- **Validación:** `idempotencyKeyRule(isCreate)` exige el encabezado al crear; una clave en el body se ignora.
- **Transiciones** (aprobar, anular, suspender): el mismo `runIdempotent`, con la clave en la fila del **historial de estado** y la precondición leída bajo bloqueo.
- **El control es la clave, no el botón.** Deshabilitar "Guardar" es experiencia de uso.
- **503:** el cliente reintenta una vez con la misma clave; si vuelve a fallar, avisa "Puedes volver a intentarlo: no se duplicará", con el formulario abierto y su clave.

## Descartado

- **Tabla central de claves:** la clave en la entidad no necesita tabla ni limpieza.
- **Contraseña en la huella:** la huella se guarda y permitiría probar contraseñas.
- **Clave en el body:** el encabezado es el estándar de facto y el reintento del cliente lo conserva solo.

## Qué implica

- Todo endpoint que crea exige el encabezado y usa `runIdempotent` con un `target` que apunta a su tabla; toda tabla que recibe creaciones lleva las dos columnas.
- Una transición sin historial donde guardar la clave es una excepción que se documenta (responderá 409 al repetirse en vez del mismo resultado).

## Dónde

`common/services/idempotency.service.js` · `common/utils/validation.utils.js` · `client/src/utils/idempotency.js` · `client/src/api/services/httpCliente.js`
