# Deuda técnica

> Lista única. Formato y reglas en [`README.md`](README.md). Revisada contra el código de la plantilla el 2026-12-01.

## Despliegue

Migraciones que deben ir antes, junto con, o una sola vez respecto del código que las usa.

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| | | | | |

## Seguridad

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| Media | El usuario de BD de la aplicación puede hacer `UPDATE`/`DELETE` sobre la bitácora | Privilegios de MySQL | SEC-12 queda como convención | ADR-0002 |
| Media | MFA no implementado | `auth/` | Con varias sesiones, un login no autorizado no cierra la sesión legítima | ADR-0001 |
| Baja | No hay test que recorra todas las rutas buscando `requirePermission` | `server/test/` | SEC-03 queda como convención | ADR-0003 |
| Media | Recuperación de contraseña por correo no implementada: un usuario que olvida la suya depende de un administrador | `auth/` | ADR-0001, decisión 8, sin cumplir | DEC-004 |
| Baja | `overrides: { effect: "3.22.5" }` en `server/package.json`: `prisma` 7.10.1 fija `effect@3.20.0` (ReDoS, GHSA-7589-6fvf-x4pw). Solo afecta al CLI y a su propia config; quitar el override cuando Prisma suba `effect` | `server/package.json` | Sin el override, `npm audit` del CI falla | CI_STANDARD |
| Baja | `vite-plugin-pwa` 2.0 arrastra `workbox-build` → `glob`/`minimatch` con vulnerabilidades moderadas. Solo corren en el build, no llegan al navegador; no bloquean el CI | `client/package.json` | Revisar al actualizar `vite-plugin-pwa` | CI_STANDARD, DEC-039 |
| Baja | `BaseDialog` y `DataTable` eligen el componente con `breakpoints.down(...)`. Se acepta porque cambia el componente, no estilos; el código nuevo usa `up(...)` | `client/src/ui-component/extended/` | Si se tocan, pasarlos a `up(...)` | DEC-040 |
| Baja | `react-big-calendar` publica su código con la transformación JSX clásica: React avisa en la consola, solo en desarrollo. No afecta el funcionamiento | `client/` (`EventCalendar`) | Revisar al actualizar `react-big-calendar` | DEC-041 |
| Baja | `GenericFormSection` repite la contraseña con botón de `TextInput` y usa un `select` sin buscador. Lo usan usuarios y perfiles; un formulario nuevo usa `ui-component/forms/` | `client/src/ui-component/extended/GenericFormSection.jsx` | Al tocar esos diálogos, pasarlos a `TextInput` y `SearchSelect` | DEC-041 |
| Baja | `nodemon` arrastra `minimatch` con una vulnerabilidad moderada (GHSA-g3hv-75wg-m249); solo en desarrollo, no bloquea el CI | `server/package.json` | Revisar al actualizar `nodemon` | CI_STANDARD |
| Media | `authRateLimit` cuenta como fallo cada `POST /api/auth/refresh` sin cookie de renovación (401), y comparte el contador con `/login`. Abrir la app sin sesión ya gasta intentos: varias personas detrás de la misma IP (la red de una clínica) agotan los 10 intentos en pocas aperturas y nadie puede entrar por 15 minutos (visto en el recorrido de `e2e/`, 2026-12-22). Propuesta: no contar la renovación sin cookie (`skip`) o darle su propio limitador | `server/src/common/middlewares/rateLimit.middleware.js`, `auth.routes.js` | Es un cambio de seguridad: requiere aprobación (AGENT_WORKFLOW, paso 6) | DEC-003 |
| Baja | Un cuerpo JSON mal formado responde 400 con el mensaje interno del parser ("Unexpected token 'n', \"null\" is not valid JSON") | `server/src/common/middlewares/error.middleware.js` | Expone detalles del parser; debería ser un mensaje fijo en español (visto en el recorrido de `e2e/`, 2026-12-22) | SECURITY_STANDARD |
| Baja | `allowPublicKeyRetrieval=true` en la `DATABASE_URL` de desarrollo (MySQL 8+ sin TLS) | `server/.env` | Expone a un MITM la clave pública; en producción usar `?ssl=true` | DEC-037 |

## Funcionalidad abierta

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| Baja | Pantalla de consulta de la bitácora y política de retención | `app/` | La bitácora crece sin límite y solo se lee por SQL | ADR-0002 |
| Baja | Socket.IO, notificaciones, cron, reportes y patrón de catálogos no están en la plantilla | `server/`, `client/` | Se construyen al primer módulo que los necesite | PROJECT_STATE |
| Media | El historial de un registro clínico muestra ids y fechas técnicas: "Mascota: — → 01a29f93-…", "Veterinario responsable: — → 01a29f93-…" y "Fecha de atención: — → 2026-12-22T21:06:39.075Z" (visto en el recorrido de `e2e/`, 2026-12-22) | `client/src/views/clinical/clinicalRecords/clinicalRecordTerms.js` (`changeValue`) y la bitácora del servidor | El veterinario lee UUID en vez del nombre de la mascota y del responsable; falta decidir si el servidor resuelve los nombres o el cliente los muestra con la ficha | ADR-0009 |

## Deriva entre código y documentos

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| | | | | |

## Calidad y tests

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| Media | El cliente no tiene runner de tests | `client/` | La verificación del cliente es lint, build y prueba manual | TESTING_STANDARD |
| Baja | El recorrido en el navegador (`e2e/`) no cubre aún: catálogos (especies, razas, vacunas), editar los datos de la clínica, revocar un consentimiento, fallecimiento, anular un registro, atender con vacuna, inasistencia, la vista de teléfono (375 px) ni el modo oscuro | `e2e/tests/` | Esas pantallas solo tienen pruebas de componentes y de la API | CI_STANDARD |
| Baja | Bundle principal del cliente de ~780 kB (250 kB gzip) | `client/vite.config.js` | Primera carga más lenta; separar vendor (`manualChunks`) si crece | — |

## Limpieza

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| — | Sin vestigios: el cliente se escribió desde cero sobre el diseño de Dandelion (DEC-038) | — | — | — |
