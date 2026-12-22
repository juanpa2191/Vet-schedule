# Estándar de integración continua y dependencias

Qué valida el CI en cada cambio y qué exige eso al trabajo diario. El workflow y sus scripts, listos para copiar, están en [`../tooling/`](../tooling/README.md).

## Qué corre

En cada push y PR a las ramas principales (`main`, `develop`), y a mano ([DEC-030](../decisiones/DEC-030-ci-health-check.md)):

| Job | Pasos | Falla si |
| --- | --- | --- |
| Servidor | `npm ci` → `npm audit` → `prisma validate` → `npm run lint` → `npm test` → resumen | El lock no coincide con `package.json`, hay una vulnerabilidad alta o crítica, el schema es inválido, hay errores de lint o un test falla |
| Cliente | `npm ci` → `npm audit` → `npm run lint` → `npm test` → `npm run build` → resumen | Una vulnerabilidad alta o crítica, errores de lint (no avisos), un test falla o el build falla (por ejemplo, un import con otras mayúsculas en Linux) |
| Base de datos | MySQL 8.0 vacío y temporal → `bdtemplate.sql` + todas las migraciones en orden → deriva de `schema.prisma` → resumen | Una migración no aplica sobre una BD nueva, se agregó una migración sin `db pull`, o se editó `schema.prisma` sin migración ([DEC-035](../decisiones/DEC-035-ci-migraciones-prisma.md)) |

Node, el del campo `volta` de cada `package.json`. El CI no tiene credenciales de desarrollo ni de producción.

### Recorrido en el navegador

`.github/workflows/e2e.yml` ("E2E · navegador") corre en cada push a `main` y a `claude/**`, en cada PR a `main` y a mano. Arma una BD MySQL 8.0 nueva con el aprovisionador, compila el cliente, arranca el servidor (que sirve `client/dist` en el mismo origen, puerto 4000) y recorre la app en Chromium con Playwright (`e2e/`, paquete propio: no suma dependencias a `server/` ni a `client/`). Cubre la plataforma, dos clínicas (primer ingreso, usuarios, perfiles, propietarios, mascotas, consulta, vacunación, fórmula con PDF, agenda) y el aislamiento entre ellas; detalle en [`e2e/README.md`](../../e2e/README.md).

| Falla si | Dónde mirar |
| --- | --- |
| Una pantalla no deja hacer el recorrido (un botón que no aparece, un error de la API, un error de JavaScript) | El paso "Recorrido" lista cada prueba; "Contexto de los fallos" imprime la página como la veía Playwright, y el log del test trae cada respuesta de error de la API (`[api] …`) y cada error de la página (`[página] …`) |

Las capturas de cada pantalla (`screenshots/`), el reporte HTML y las trazas de los fallos quedan en el artefacto `e2e-recorrido`. Las credenciales del workflow son de un solo uso y solo existen en esa BD.

## Resumen de cada ejecución

Cada job publica un resumen con gráficos Mermaid en la página de la ejecución (`$GITHUB_STEP_SUMMARY`), a partir del JSON que ya escriben Jest y ESLint: tests pasados/fallidos/omitidos, los fallidos, las suites más lentas, lint por regla con su explicación en español y enlaces a cada línea, y tamaño del build ([DEC-033](../decisiones/DEC-033-resumen-ci.md)). El paso de resumen corre aunque un paso anterior falle.

## Reglas para quien cambia código

1. **Dependencias con npm.** `npm install <paquete>` y se versiona el `package-lock.json` que cambie. Nada de mezclar gestores ni de dejar el lock fuera de git.
2. **Una dependencia nueva requiere aprobación** (propuesta de cambio con el motivo) y versión fija cuando la librería tiene historial de romper en versiones menores.
3. **Lint limpio de errores** en los dos proyectos antes de dar por terminado un cambio. Las advertencias de code smells (`eslint-plugin-sonarjs`) se revisan: se corrigen o, si son falsos positivos, se marcan **en su línea** con el motivo ([DEC-034](../decisiones/DEC-034-code-smells-sonarjs.md)):

   ```js
   // eslint-disable-next-line <regla> -- <motivo> (DEC-034)
   ```

   Nunca se desactiva una regla para un archivo entero ni sin motivo.
4. **Un PR a una rama principal debe pasar el CI.** Si falla, se corrige la causa; no se salta un paso ni se marca un test como omitido.
5. **Cambios de esquema:** migración + `db pull` + `prisma generate` en el mismo commit que el código.
6. **Vulnerabilidades.** `npm audit --audit-level=high` corre sobre todas las dependencias, también las de desarrollo (el CLI de Prisma corre en el CI y en el despliegue). Una alta o crítica se corrige actualizando el paquete. Si la corrección no está publicada en el paquete que la arrastra, se fuerza la versión corregida de la dependencia transitiva con `overrides` en `package.json` (misma versión mayor), se prueba y se anota en [`debt/TECHNICAL_DEBT.md`](../debt/TECHNICAL_DEBT.md) para quitarla cuando el paquete se actualice. No se baja de versión mayor ni se usa `npm audit fix --force` sin revisar qué cambia. Las moderadas no bloquean: se revisan al actualizar dependencias.
7. **Un test que lee archivos de fuera de `server/`** (migraciones, fichas DEC) funciona en el CI porque se clona el repositorio entero.

## Health check

`GET /api/app/health`, pública y sin parámetros: **200** `{ status: "ok", service: "<proyecto>-api", database: "ok" }` si la BD responde `SELECT 1` en 3 s; **503** con `status: "error"`, `database: "down"` si no. Atiende `HEAD`, lleva `Cache-Control: no-store` y no expone versión, uptime ni el error (el motivo va solo al log). `service` identifica la aplicación cuando el servidor aloja varias.

## Pendiente típico al adoptar

- Protección de ramas en GitHub (exigir el CI para fusionar).
- Monitor externo sobre el health check.
- Cobertura (`jest --coverage`) y diferencia contra la rama base en el resumen.
