# DEC-034 — Code smells con eslint-plugin-sonarjs, como advertencias

**Tipo:** Obligatoria · Base · **ADR:** — (infraestructura)

## Decisión

- **`eslint-plugin-sonarjs` 4.x**, con versión fija, en servidor y cliente (la 3.0.7 no declaraba `ts-api-utils` y exigía `typescript` aparte).
- **Reglas:** las de `recommended`, pasadas de error a **advertencia**: no bloquean el CI y se ven en su resumen ([DEC-033](DEC-033-resumen-ci.md)). Las que la configuración trae apagadas siguen apagadas.
- **Apagadas en los dos proyectos:** `todo-tag` (los pendientes viven en la deuda), `no-unused-vars` y `unused-import` (duplican la regla de ESLint, que ya es error).
- **Apagadas en los tests:** `no-hardcoded-passwords`, `no-hardcoded-ip`, `no-clear-text-protocols`, `super-linear-regex` (datos de prueba inventados a propósito).
- **Falsos positivos en el código de la aplicación:** se marcan en su línea, con el motivo:

  ```js
  // eslint-disable-next-line <regla> -- <motivo> (DEC-034)
  ```

  Típicos: constantes de eventos que parecen contraseñas, el hash de relleno del login, `Math.random` en la espera entre reintentos, regex acotadas sobre texto propio.
- **Línea base:** al activarlo se registran cuántas advertencias había por proyecto y por regla, para medir la tendencia.

## Descartado

- **Reglas de sonarjs como errores:** el CI quedaría en rojo por código existente que funciona.
- **Desactivar una regla para todo el código por un falso positivo:** se marca la línea y la regla sigue protegiendo el código nuevo.

## Qué implica

- Una advertencia nueva se revisa: se corrige o se marca con motivo. Sin desactivaciones sin motivo ni para un archivo entero.
