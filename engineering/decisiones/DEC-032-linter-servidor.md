# DEC-032 — ESLint en el servidor, con las reglas recomendadas

**Tipo:** Obligatoria · Base · **ADR:** — (infraestructura)

## Decisión

- **ESLint 9 con `@eslint/js` recommended**, la misma versión que el cliente, en `server/eslint.config.js` (flat config).
  - Globales de Node en todo el servidor y de Jest en `test/`.
  - `.cjs` como CommonJS (configuración de PM2).
  - Se excluyen `logs/`, `coverage/` y carpetas de subidas.
- **`no-unused-vars` respeta las dos formas de descartar a propósito:** el prefijo `_` (`{ x_version: _version, ...rest }`, un argumento que la firma exige como `_next` del manejador de errores) y el resto de una desestructuración.
- **Los errores bloquean el CI**: `npm run lint` corre antes de los tests. También `npm run lint:fix`.
- **Sin reglas de estilo ni Prettier en el servidor:** no se reformatea el código existente.

## Descartado

- **Prettier en el servidor:** reformatearía todo en un solo cambio. En un proyecto nuevo se puede adoptar desde el principio.

## Qué implica

- `npm run lint` en `server/` antes de dar por terminado un cambio; el CI lo exige.
- Algo descartado a propósito se nombra con `_` o se separa con `...resto`; no se desactiva la regla en la línea.
