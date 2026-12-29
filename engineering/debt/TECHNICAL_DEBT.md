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
| Baja | Un cuerpo JSON mal formado responde 400 con el mensaje interno del parser ("Unexpected token 'n', \"null\" is not valid JSON") | `server/src/common/middlewares/error.middleware.js` | Expone detalles del parser; debería ser un mensaje fijo en español (visto en el recorrido de `e2e/`, 2026-12-22) | SECURITY_STANDARD |
| Baja | `allowPublicKeyRetrieval=true` en la `DATABASE_URL` de desarrollo (MySQL 8+ sin TLS) | `server/.env` | Expone a un MITM la clave pública; en producción usar `?ssl=true` | DEC-037 |

## Funcionalidad abierta

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| Baja | Pantalla de consulta de la bitácora y política de retención | `app/` | La bitácora crece sin límite y solo se lee por SQL | ADR-0002 |
| Baja | Socket.IO, notificaciones y reportes no están en la plantilla (cron y catálogos ya existen) | `server/`, `client/` | Se construyen al primer módulo que los necesite | PROJECT_STATE |
| Media | Adaptador del proveedor tecnológico de factura electrónica real: hoy solo existe el simulado | `server/src/modules/billing/electronicDocuments/providers.js` | Sin él no se puede facturar electrónicamente en producción; depende de que Juan elija el proveedor y quién lo paga (ADR-0017, preguntas A, B y C) | ADR-0017 |
| Media | Municipios DANE con semilla parcial (37: capitales y área metropolitana de Medellín) | `database/migrations/0030_seed_billing.sql`, Administración → Municipios | Un propietario o una clínica de otro municipio no se puede facturar hasta que la plataforma lo agregue; cargar la lista completa del DANE | ADR-0017 |
| Baja | Volver del modo de factura electrónica al recibo interno no tiene pantalla en la plataforma | `platform/clinics` | Hoy solo por SQL; la clínica no puede hacerlo a propósito (ADR-0017, decisión 9) | ADR-0017 |
| Baja | El selector de municipio busca con el listado (`pagination_municipalities`), porque el selector estándar de catálogos tiene tope fijo y no busca | `client/src/api/requests/municipalitiesApi.js`, `common/services/master.service.js` | Con la lista DANE completa (~1.100) el selector estándar no alcanzaría; falta búsqueda en `select` de `defineMaster` | ADR-0017 |
| Baja | Reportes de caja (ventas, IVA por período, cierres) a Excel | `billing/` | Hoy se ven en pantalla y en el PDF de cada cierre | ADR-0017, DEC-027 |
| Media | Adaptador real de WhatsApp (Cloud API de Meta o un intermediario): hoy solo existe el simulado; espera las preguntas A a D de ADR-0023 y el trámite de Tech Provider con Meta. Con él, crear las plantillas de los recordatorios (`recordatorio_cita`, `recordatorio_vacuna`, `recordatorio_desparasitacion`) y "Retomar la conversación" en la WABA de cada clínica | `server/src/modules/clinical/conversations/whatsappProviders.js` | Sin él la bandeja y los recordatorios por WhatsApp no salen del servidor | ADR-0023 |
| Baja | Crear un propietario desde la bandeja de WhatsApp (decisión 4 de ADR-0023): hoy una conversación "Sin identificar" solo se liga a un propietario existente | `client/src/views/clinical/conversations/components/LinkDialog.jsx` | Quien atiende tiene que ir a Propietarios, crearlo y volver a ligar | ADR-0023 |
| Baja | El listado de clínicas de la plataforma no muestra si cada clínica tiene WhatsApp conectado (decisión 8 de ADR-0023) | `platform/clinics` | La plataforma no ve qué clínicas usan la bandeja | ADR-0023 |
| Baja | Los desplegables de los filtros de los listados actuales muestran opciones fijas o de todo el catálogo, no solo las que tienen datos (DEC-050): falta el endpoint de opciones de cada listado, con alcance de clínica | `client/src/views/`, `server/src/modules/` | Se puede elegir una opción que no trae resultados | ADR-0024 |
| Baja | Los formularios actuales no usan el botón "+" para crear desde el desplegable (DEC-052): el componente existe (`CreatableSelect`, `WithCreateButton`) | `client/src/views/` | Hay que salir del formulario para crear el registro que falta | ADR-0024 |
| Baja | Filtro "Código DANE" de Municipios: con más de 5 caracteres el servidor responde 400 y la tabla conserva el resultado anterior; falta el tope en el campo | `client/src/views/admin/municipalities/` | Parece que el filtro no hizo nada | ADR-0024, qa-1 |
| Baja | Filtro "Nombre o apellido" de Usuarios: escribir el nombre y el apellido juntos no encuentra nada, porque el servidor busca en cada campo por separado | `server/src/modules/security/users/` | Hay que buscar solo por uno de los dos | ADR-0024, qa-1 |
| Baja | Detalles visuales de los listados: "Inactivo" sale dos veces en "Ver detalle" de un catálogo inactivo; en modo oscuro la lista del desplegable del encabezado casi no se separa de la tabla; la etiqueta de los buscadores largos se corta en el encabezado; el filtro de fecha del encabezado a 1440 px corta los dos últimos dígitos del año ("29/12/20") en Movimientos, Entradas, Ventas, Caja y Recordatorios | `client/src/ui-component/extended/` | Se entiende, pero se ve descuidado | ADR-0024, qa-1 |

## Deriva entre código y documentos

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| | | | | |

## Calidad y tests

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| Baja | `appointments.waitingRoom.test.js` ("acciones permitidas: llegó solo hoy…") falla a veces: toma `now` antes de crear la cita con `new Date()`; si entre las dos cambia el milisegundo, la cita empieza después de `now` y falta `noShow`. Es del test, no del producto | `server/test/` | Puede poner el CI en rojo sin motivo; se corrige con una hora de inicio fija anterior a `now` | ADR-0024, ficha 3 |
| Baja | El recorrido en el navegador (`e2e/`) no cubre aún: catálogos (especies, razas, vacunas), editar los datos de la clínica, revocar un consentimiento, fallecimiento, anular un registro, atender con vacuna, inasistencia, la vista de teléfono (375 px) ni el modo oscuro | `e2e/tests/` | Esas pantallas solo tienen pruebas de componentes y de la API | CI_STANDARD |
| Baja | La conversación de WhatsApp creada por la recepción o por un recordatorio puede chocar con `uq_conversations_clinic_contact` si dos escrituras del mismo celular coinciden: el recordatorio repite su transacción una vez; el webhook responde con error (no 200) y Meta reintenta la entrega (el `UNIQUE` del id hace inofensivo el reintento) | `server/src/modules/clinical/conversations/conversationsIngest.service.js` | Solo un reintento de más; no pierde ni duplica mensajes | ADR-0023 |
| Baja | El recorrido `e2e/tests/14-conversations.spec.js` se escribió sin correrlo en local (no hubo navegador en la máquina de desarrollo); lo valida el CI. Su flujo de servidor se probó por la API | `e2e/` | Un selector puede necesitar ajuste en la primera corrida del CI | Fase 13 |
| Baja | Bundle principal del cliente de ~780 kB (250 kB gzip) | `client/vite.config.js` | Primera carga más lenta; separar vendor (`manualChunks`) si crece | — |

## Limpieza

| Prioridad | Qué | Dónde | Por qué importa | Origen |
| --- | --- | --- | --- | --- |
| — | Sin vestigios: el cliente se escribió desde cero sobre el diseño de Dandelion (DEC-038) | — | — | — |
