# DEC-004 — Código de recuperación con hash, 5 intentos y uno por usuario

**Tipo:** Vigente · Base · **ADR:** [0001](../adr/0001-seguridad-autenticacion.md)

## Contexto

Código generado con `Math.random()`, guardado en claro, sin límite de intentos, y un token de reset devuelto en la respuesta.

## Decisión

- **Código de 6 dígitos** con `crypto.randomInt`, válido **15 minutos**.
- En la BD solo su **HMAC-SHA256** ligado al usuario (clave derivada de `JWT_SECRET`).
- **5 intentos** por código, descontados **antes** de comparar y de forma atómica: peticiones en paralelo no prueban más.
- **Un código vigente por usuario** (`UNIQUE(use_id)`, upsert): pedir otro invalida el anterior.
- **Respuesta idéntica** exista o no el correo, con un tiempo mínimo de 300 ms y el envío desacoplado de la respuesta.
- Restaurar la contraseña levanta el bloqueo de login y cierra todas las sesiones.
- Los `*_by` de la tabla quedan en `NULL`: quien pide o prueba un código no tiene sesión.

## Descartado

- **Poner al dueño de la cuenta como autor de la solicitud:** cualquiera puede pedir un código para cualquier correo; sería inventar el autor.

## Dónde

`modules/auth/auth.service.js` · `common/utils/resetCode.utils.js` · `tbl_password_resets`
