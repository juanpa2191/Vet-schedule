# Arquitectura de referencia

Cómo está construido un sistema que sigue esta plantilla. **Estado verificado en el código al 2026-12-01.** Lo marcado *(al agregar)* es parte de la arquitectura de referencia pero todavía no está en el código de la plantilla: se construye como se describe cuando un proyecto lo necesite. El inventario de paquetes y carpetas está en [`STACK.md`](STACK.md).

## Piezas

```text
                 navegador
                     │  cookies httpOnly (token 15 min + refresh_token 7 días)
                     ▼
┌──────────────── client/ ────────────────┐
│ React 19 + Vite · MUI 7                  │
│ diseño Dandelion Pro (DEC-038)           │
│ react-router 7 · axios (httpCliente)     │
│ socket.io-client (*)                     │
└──────────────┬──────────────────────────┘
               │ /api/*  (y Socket.IO *)
               ▼
┌──────────────── server/ ────────────────┐
│ Express 4 (ESM) · Socket.IO (*)          │
│ modules/  → routes · validation ·        │
│             controller · service         │
│ common/   → middlewares, servicios       │
│             transversales, utilidades    │
│ Prisma 7 (adapter mariadb) — único       │
│ acceso a datos                           │
└──────────────┬──────────────────────────┘
               ▼
        MySQL 8+ (UTC) — bdtemplate.sql + migrations/

(*) al agregar
```

Monolito sobre una sola base de datos: la atomicidad se resuelve con transacciones locales, sin sagas ni compensaciones ([ADR-0004](adr/0004-integridad-transaccional.md)). Integraciones externas (correo, almacenamiento de archivos, colas): se listan aquí **solo** las que existen en el código. Hoy: el proveedor tecnológico de factura electrónica, detrás de un adaptador (`billing/electronicDocuments/providers.js`); solo existe el simulado, el real queda por elegir ([ADR-0017](adr/0017-billing.md), decisión 11). Sus credenciales se guardan cifradas con `BILLING_SECRETS_KEY`. Y el canal de los recordatorios al propietario (correo o WhatsApp), también detrás de un adaptador (`clinical/reminders/channels.js`); solo existe el simulado, que guarda el mensaje sin enviarlo, y el real espera la elección de Juan ([ADR-0018](adr/0018-reminders.md), decisión 9). Sus credenciales se cifran con `MESSAGING_SECRETS_KEY`. Y WhatsApp de la clínica (bandeja y recordatorios), detrás del puerto `clinical/conversations/whatsappProviders.js` (`send(message, account)` y `downloadMedia(mediaId, account)`); solo existe el simulado (`simulatedWhatsapp.js`), y el adaptador real de Meta o de un intermediario espera las preguntas A a D de [ADR-0023](adr/0023-conversations.md). La cuenta de cada clínica (`tbl_whatsapp_accounts`) guarda sus credenciales cifradas con la misma `MESSAGING_SECRETS_KEY`; con la cuenta activa, los recordatorios por WhatsApp salen por este puerto y no por el canal de los recordatorios.

## Camino de una petición

```text
app.js: helmet → httpLogger → CORS (allowlist) → body parsers → cookie-parser → compression
        → limpieza de entrada → subida de archivos → estáticos de la SPA → rate limit → /api
router: verifyToken → requirePermission(perId) → schema → validate → controller
controller: arma el contexto desde req.user y llama al service; errores con next(err)
service: regla de negocio; escribe en withTransaction / withLockedTransaction,
         audita con writeAudit(tx) en la misma transacción
error.middleware: traduce el error a HTTP (400/403/404/409/422/503/500)
```

El pipeline del router es obligatorio: [`ENDPOINT_STANDARD.md`](standards/ENDPOINT_STANDARD.md).

**La única escritura sin sesión: el webhook de WhatsApp** (`/api/app/whatsappWebhook`, módulo `app/whatsappWebhook`, [ADR-0023](adr/0023-conversations.md), decisión 5). `app.js` le deja el cuerpo crudo (`express.raw`, 1 MB) antes de los parsers generales; tiene su propio límite de peticiones (600 por minuto por IP) y no cuenta en el general de `/api`. `GET` responde la verificación de Meta con `WHATSAPP_VERIFY_TOKEN`; `POST` verifica `X-Hub-Signature-256` (HMAC SHA-256 del cuerpo crudo con `WHATSAPP_APP_SECRET`, comparación de tiempo constante) **antes** de interpretar el cuerpo: sin firma válida, 401 sin escribir nada. La clínica sale del id del número (`wac_phone_number_id`), la única lectura entre clínicas (`runWithoutClinicScope`); el resto corre en `runInClinicScope` de esa clínica. Un número desconocido o una cuenta que no está activa se descarta con 200 y un evento de seguridad. Los mensajes y estados se guardan en una transacción por cambio y responde 200 después del commit; los archivos se descargan después. Meta solo entrega a una dirección HTTPS pública: el webhook real exige que la app esté desplegada (pregunta D del ADR). El manejador de errores (`createErrorMiddleware`, con los mensajes de `modules/main.uniques.js`) va siempre al final de `app.js`. Una ruta `/api/*` inexistente responde 404 JSON antes del fallback de la SPA.

## Servicios transversales (`server/src/common/`)

| Pieza | Qué garantiza | Decisión |
| --- | --- | --- |
| `middlewares/authjwt.middleware.js` (`verifyToken`) | Firma válida, sesión viva en `tbl_sessions`, usuario activo | [DEC-002](decisiones/DEC-002-sesiones-access-refresh.md) |
| `middlewares/requirePermission.middleware.js` + `services/effectivePermissions.service.js` | Permiso efectivo resuelto en cada petición | [ADR-0003](adr/0003-autorizacion-permisos.md), [DEC-026](decisiones/DEC-026-permisos-usuario-conceder-negar.md) |
| `middlewares/validate.middleware.js` | Corta con 400 si el esquema de `express-validator` falla | [`ENDPOINT_STANDARD`](standards/ENDPOINT_STANDARD.md) |
| `services/transaction.service.js` | `REPEATABLE READ`, bloqueo primero y en orden fijo, espera de 3 s, reintento acotado | [DEC-012](decisiones/DEC-012-transacciones-bloqueos.md), [DEC-015](decisiones/DEC-015-reintento-interbloqueo.md) |
| `services/idempotency.service.js` (`runIdempotent`) | Creación y transición idempotentes por `Idempotency-Key` | [DEC-016](decisiones/DEC-016-idempotencia-por-clave.md) |
| `services/audit.service.js` (`writeAudit`) | Bitácora `tbl_audit_log` dentro de la transacción | [DEC-007](decisiones/DEC-007-bitacora-funcional.md) |
| `services/session.service.js` | Sesiones, rotación del refresh, revocación | [DEC-002](decisiones/DEC-002-sesiones-access-refresh.md) |
| `services/master.service.js` + `utils/masterRouter.utils.js` *(al agregar)* | Catálogos declarativos (`defineMaster`) | [DEC-020](decisiones/DEC-020-patron-maestro-servidor.md) |
| `services/export.service.js` *(al agregar)* | Reportes Excel y PDF de listados | [DEC-027](decisiones/DEC-027-reportes-listados.md) |
| `utils/pagination.utils.js` (`paginate`) | Todo listado paginado, tope de 100; filtros en `AND` | [DEC-013](decisiones/DEC-013-paginacion.md), [DEC-022](decisiones/DEC-022-filtros-listados.md) |
| `utils/money.utils.js` *(al agregar)* | Aritmética decimal exacta y un solo redondeo | [DEC-024](decisiones/DEC-024-aritmetica-monetaria.md) |
| `middlewares/error.middleware.js` + `utils/dbErrors.utils.js` | Mensajes seguros; códigos de Prisma y MySQL a HTTP | [`ERROR_HANDLING_STANDARD`](standards/ERROR_HANDLING_STANDARD.md) |
| `constants/permissions.constants.js` | Catálogo único de `per_id`; el cliente lo lee con `get_catalog` | [ADR-0003](adr/0003-autorizacion-permisos.md) |
| `constants/status.constants.js` | Estados de visibilidad por clave simbólica, verificados al arrancar | [DEC-025](decisiones/DEC-025-estados-clave-simbolica.md) |
| `services/fileStorage.service.js` + `middlewares/upload.middleware.js` | Archivos subidos en `FILES_DIR` (fuera de la app), con clave generada por el servidor, escritura atómica y ruta verificada; subida `multipart` con `multer` en memoria (10 MB, un archivo) solo en las rutas que la necesitan | [DEC-049](decisiones/DEC-049-almacenamiento-archivos.md), [ADR-0020](adr/0020-attachments.md) |
| `constants/uniqueConstraints.constants.js` + `modules/main.uniques.js` | Mensaje de cada índice `UNIQUE` para el 409, declarado por cada módulo en `<módulo>.uniques.js` | [DEC-036](decisiones/DEC-036-mensajes-duplicado-unique.md) |

## Módulos base

Los que trae la plantilla full-stack antes del dominio:

| Servidor (`server/src/modules/`) | Cliente (`client/src/views/`) | Nivel |
| --- | --- | --- |
| `auth/` (login, refresh, logout, verify_token, tema, cambio de la propia contraseña; recuperación por correo *(al agregar)*) | `pages/authentication/`, `account/ChangePasswordDialog.jsx` | — |
| `security/users` | `security/users/` | CRUD complejo |
| `security/profiles` | `security/profiles/` | CRUD complejo |
| `security/permissions` (catálogo, permisos por perfil y excepciones por usuario) | `security/profiles/components/ProfilePermissionsDialog.jsx`, `security/users/components/UserPermissionsDialog.jsx` | CRUD complejo (asignaciones) |
| `app/general` (menú) | layout, `dashboard/` | — |
| `app/notifications` *(al agregar)* | campana del encabezado | CRUD simple, de autoservicio |
| `app/health` | — | Público ([DEC-030](decisiones/DEC-030-ci-health-check.md)) |
| `app/whatsappWebhook` (webhook de WhatsApp, ADR-0023) | — | Público con firma (única escritura sin sesión) |

Los módulos del dominio veterinario (áreas `admin`, `clinical`, `inventory`, `billing` y `platform`) están en [`PROJECT_STATE.md`](PROJECT_STATE.md), fila "Módulos"; el último es `clinical/conversations` (bandeja de WhatsApp, [ADR-0023](adr/0023-conversations.md)).

## Varias clínicas (ADR-0015)

Una base compartida para todas las veterinarias, con `cli_id` en las raíces. `verifyToken` abre un contexto con la clínica de la sesión y la extensión de Prisma la suma a toda consulta de un modelo con `cli_id`; sin contexto, la consulta falla ([DEC-045](decisiones/DEC-045-alcance-clinica-central.md)). La clínica reservada "Plataforma" administra las clínicas desde el área `platform` ([DEC-046](decisiones/DEC-046-area-platform.md)): crearlas con su primer Administrador (contraseña temporal), editarlas y suspenderlas. Perfiles por clínica; especies y razas comunes, que solo gestiona la plataforma. Un cliente que exija su propia base recibe otro despliegue del mismo código con su `DATABASE_URL`.

## Archivos subidos (ADR-0020)

Los adjuntos de la historia clínica y la foto de la mascota viven en el disco del servidor, en la carpeta `FILES_DIR` (en desarrollo `server/storage/`, fuera de git; en producción una ruta fuera de la carpeta de la aplicación, que un despliegue no borra), detrás del puerto `fileStorage.service.js`, que permite cambiar a un almacenamiento compatible con S3 sin tocar los módulos ([DEC-049](decisiones/DEC-049-almacenamiento-archivos.md)). La ruta es `<cli_id>/<año>/<mes>/<att_id>`: cada clínica tiene su carpeta y nada del nombre viene del usuario. El archivo se escribe antes de la transacción que crea su fila y se borra si esa transacción falla; la fila manda (un archivo sin fila no existe para la app y lo borra `attachments-cleanup`; una fila sin archivo se responde "Archivo no disponible."). Nunca se sirven como estáticos: `GET /api/clinical/attachments/get_attachment_file` y `GET /api/clinical/pets/get_pet_photo` buscan la fila con el alcance de clínica y responden con `nosniff`, `Cache-Control: private, no-store` y `Content-Security-Policy: sandbox`. **`FILES_DIR` se respalda junto con la base de datos.**

## Datos

- Tablas base: `tbl_users`, `tbl_profiles`, `tbl_permissions`, `tbl_pages`, `tbl_profile_permissions`, `tbl_page_permissions`, `tbl_user_permissions`, `tbl_status`, `tbl_sessions`, `tbl_login_attempts`, `tbl_audit_log` y `tbl_schema_migrations` (la crea el aprovisionamiento, [DEC-037](decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)). Al agregar: páginas puntuales por usuario, códigos de recuperación y notificaciones.
- `schema.prisma` se genera por introspección (`prisma db pull`), no con `prisma migrate`.
- Convenciones: prefijo de tres letras por tabla, seis columnas de autoría, eliminación lógica con el estado `DELETED`, UTC. Ver [`DATABASE_STANDARD`](standards/DATABASE_STANDARD.md).

## Tiempo real *(al agregar)*

Socket.IO con handshake autenticado por el mismo JWT. Cada conexión entra a `user:<useId>` y `session:<sid>`; los eventos dirigidos van a esas salas. Los eventos globales de refresco (`refresh-<módulo>`) no llevan datos. Los sockets se emiten **después** del commit, nunca dentro de la transacción.

## Menú y rutas del cliente

El sidebar se arma en runtime desde `tbl_pages` / `tbl_page_permissions` (`GET /app/get_menu`). Las rutas protegidas se declaran en `client/src/routes/MainRoutes.jsx`, con `handle.title` y envueltas en `RequirePermission` con la ruta del permiso `view`. Las migas de pan salen del mismo menú (grupo / página), sin `menu-items/`.

## Procesos automáticos

`server/src/cron/index.js` registra los jobs de `node-cron` (`name`, `schedule` en UTC, `handler`) y `server.js` los arranca con `startCronJobs()`, salvo en `development` y `test`. Hoy hay tres: `billing-retry` (cada 10 minutos, `CRON_BILLING_RETRY`) reenvía al proveedor las facturas y notas crédito electrónicas pendientes o con error de envío, clínica por clínica dentro de `runInClinicScope` ([ADR-0017](adr/0017-billing.md)); y `reminders-dispatch` (cada 15 minutos, `CRON_REMINDERS`) crea los avisos de citas y próximas vacunas que vencen y los envía después del commit, dentro de la ventana de cada clínica, en las clínicas con recordatorios activos ([ADR-0018](adr/0018-reminders.md)); y `attachments-cleanup` (a las 8:00 UTC, las 3:00 en Colombia, `CRON_ATTACHMENTS_CLEANUP`) borra los archivos de `FILES_DIR` con más de 24 horas que no tienen fila en `tbl_attachments` y los temporales de escrituras interrumpidas, leyendo las filas sin alcance de clínica ([ADR-0020](adr/0020-attachments.md), decisión 6). Un job que escribe sigue las reglas de un endpoint (transacción de la utilidad, bloqueo, bitácora con autor de sistema). Los procesos de conciliación **reportan, no corrigen** ([ADR-0004](adr/0004-integridad-transaccional.md), decisión 11).

## Arranque

En desarrollo, `server.js` primero aprovisiona la BD (crea la base, aplica `bdtemplate.sql` y las migraciones pendientes) y corre el seed ([DEC-037](decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)). En todo entorno, falla y no arranca si falta `JWT_SECRET` o si el catálogo de estados de la BD no coincide con las constantes. Registra `uncaughtException` y `unhandledRejection` y sale, para que PM2 reinicie limpio ([DEC-011](decisiones/DEC-011-endurecimiento-base.md)).
