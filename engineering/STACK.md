# Stack técnico

Con qué se construye y cómo se organiza el código. Las reglas de cada capa están en [`standards/`](standards/README.md); aquí va el inventario. Versiones instaladas en esta plantilla (2026-12). Las marcadas *(al agregar)* son del sistema de referencia y todavía no están instaladas: se agregan cuando un módulo las necesite.

## Lenguajes

| Dónde | Lenguaje | Módulos |
| --- | --- | --- |
| Servidor | JavaScript (Node 24), **ESM** (`"type": "module"`) | `import`/`export`, sin TypeScript |
| Cliente | JavaScript + JSX (React) | ESM vía Vite |
| Base de datos | SQL de MySQL 8.0 o superior | Migraciones `.sql` numeradas |
| CI | YAML de GitHub Actions + scripts Node (`.mjs`) sin dependencias | — |

Código, tablas, rutas y nombres técnicos **en inglés**; todo lo que ve el usuario (mensajes, etiquetas, errores de negocio) **en español** ([DEC-017](decisiones/DEC-017-areas-idioma-nombres.md)). La documentación de `engineering/` va en español.

## Versiones y gestor de paquetes

| Pieza | Versión de referencia |
| --- | --- |
| Node | 24 LTS, fijada con Volta en el `package.json` de cada proyecto (`"volta": { "node": "24.21.0" }`; `engines` admite desde 20.19) |
| Gestor de paquetes | **npm** con `package-lock.json` versionado; se instala con `npm ci` ([DEC-030](decisiones/DEC-030-ci-health-check.md)). Los scripts de instalación que npm 11 bloquea se aprueban por versión en `allowScripts` del `package.json` (Prisma en el servidor, esbuild en el cliente) |
| MySQL | 8.0 o superior (probado con 26.7), colación única `utf8mb4_0900_ai_ci` |

### Servidor (`server/`)

| Necesidad | Paquete |
| --- | --- |
| HTTP | `express` 4 |
| Acceso a datos | `prisma` / `@prisma/client` 7 con `@prisma/adapter-mariadb` + `mariadb` (único acceso a la BD, [DEC-001](decisiones/DEC-001-prisma-acceso-unico.md)). Generador `prisma-client-js` (JavaScript): el generador `prisma-client` de Prisma 7 produce solo TypeScript |
| Validación de entrada | `express-validator` 7 |
| Sesión | `jsonwebtoken` 9 + cookies (`cookie-parser`) |
| Contraseñas | `bcryptjs` 3 (JavaScript puro, mismos hashes que `bcrypt`, sin compilación nativa al instalar) |
| Endurecimiento | `helmet` 7, `express-rate-limit` 7, `compression` |
| Logs | `winston` 3 (archivo + consola) |
| Entorno | `dotenv` (`src/bootstrap/loadEnv.js`) |
| Tiempo real | `socket.io` 4 *(al agregar)* |
| Correo | `nodemailer` 6 *(al agregar)* |
| Tareas programadas | `node-cron` 4 (`billing-retry`, `reminders-dispatch`, `attachments-cleanup`; `server/src/cron/`) |
| Subida de archivos | `multer` 2.5 (multipart en memoria, un archivo de hasta 10 MB, solo en las rutas de subida; [ADR-0020](adr/0020-attachments.md), [DEC-049](decisiones/DEC-049-almacenamiento-archivos.md)). Los archivos van a `FILES_DIR` por `fileStorage.service.js` |
| Reportes | `pdfkit` 0.17 (fórmula, recibo, arqueo); `exceljs` 4.4.0 instalado para la carga del inventario desde Excel (fase 11; `unzipper` fijado en 0.12.5 en `overrides` por una alerta de seguridad), los reportes de listados *(al agregar)* |
| Fechas | `Date` nativo en UTC; `dayjs` *(al agregar)* |
| Ids | `crypto.randomUUID` de Node; `uuid` 11 instalado |
| Tests | `jest` 29 (ESM con `--experimental-vm-modules`), `supertest` opcional *(al agregar)* |
| Lint | `eslint` 9 + `@eslint/js` recommended + `eslint-plugin-sonarjs` 4 (advertencias) |
| Procesos | PM2 en un VPS con Nginx delante (`ecosystem.config.cjs`, `scripts/deploy-vps.sh`, [DEC-055](decisiones/DEC-055-despliegue-vps.md)) |

### Cliente (`client/`)

| Necesidad | Paquete |
| --- | --- |
| UI | `react` 19, `react-dom` 19 |
| Build | `vite` 7 |
| Componentes | `@mui/material` 7 + `@mui/icons-material` 7 con el diseño de **Dandelion Pro** migrado ([DEC-038](decisiones/DEC-038-dandelion-base-visual.md)); `@mui/x-date-pickers` 9 (fechas), `@mui/x-charts` 9 (gráficos) ([DEC-041](decisiones/DEC-041-biblioteca-componentes.md)) |
| Fuente | `@fontsource/open-sans` (local, sin Google Fonts) |
| Rutas | `react-router` / `react-router-dom` 7 (`createBrowserRouter`) |
| HTTP | `axios`, una sola instancia (`api/services/httpCliente.js`) |
| Formularios | `react-hook-form` 7 |
| Avisos | `react-toastify` 11 |
| Tiempo real | `socket.io-client` 4 *(al agregar)* |
| Calendario | `react-big-calendar` (con `date-fns`, sin `moment`) |
| Fechas | `date-fns` 4 |
| Lint y formato | `eslint` 9 (flat config) + `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-sonarjs`, `prettier` 3 |
| Tests | `vitest` 5 + `@testing-library/react` 16, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom` |
| PWA (opcional) | `vite-plugin-pwa` ([DEC-039](decisiones/DEC-039-pwa-opcional.md)) |

No se agrega una dependencia nueva sin motivo escrito en la propuesta de cambio. Antes de sumar una librería, verificar que no la cubra ya lo instalado (por ejemplo, `Prisma.Decimal` ya es `decimal.js`, [DEC-024](decisiones/DEC-024-aritmetica-monetaria.md)).

## Estructura del repositorio

```text
<repo>/
├── README.md                   cómo arrancar la plantilla
├── CLAUDE.md, AGENTS.md        puntos de entrada para agentes (solo apuntan a engineering/)
├── package.json                atajos opcionales (instalar y correr los dos proyectos); sin dependencias
├── .github/                    CI (workflows/ci.yml) y sus scripts
├── engineering/                este sistema de ingeniería
├── docs/                       backlog, specs en borrador (no son reglas)
├── database/
│   ├── bdtemplate.sql          schema base congelado
│   └── migrations/NNNN_*.sql   cambios numerados
├── server/                     proyecto Node independiente
└── client/                     proyecto Node independiente
```

Cliente y servidor son proyectos separados, cada uno con su `package.json` y su `package-lock.json`. Se arrancan por separado (`npm run dev` en cada uno) o juntos desde la raíz.

### Servidor

```text
server/
├── app.js                      pipeline global de Express (DEC-011)
├── server.js                   arranque: aprovisiona la BD en desarrollo, verifica catálogos, HTTP
├── prisma.config.js            configuración del CLI de Prisma 7 (lee DATABASE_URL)
├── eslint.config.js, jest.config.js
├── .env.template               versionado; .env se crea solo en el primer arranque de desarrollo
├── prisma/
│   ├── schema.prisma           por introspección (db pull), nunca prisma migrate
│   └── seed.js                 catálogos idempotentes y primeros usuarios (SEED_ADMIN_*, SEED_PLATFORM_*)
├── scripts/dbSetup.js          npm run db:setup: aprovisiona y siembra a mano (DEC-037)
├── src/
│   ├── bootstrap/              loadEnv.js (crea/carga .env), dbProvision.js (DEC-037)
│   ├── modules/<área>/<módulo>/   *.routes.js · *.validation.js · *.controller.js · *.service.js · *.uniques.js
│   ├── modules/main.routes.js     monta todo bajo /api/<área>/<módulo>
│   ├── modules/main.uniques.js    reúne los UNIQUE de cada módulo (DEC-036)
│   ├── common/
│   │   ├── configs/            env, dbUrl, prismaClient, cors, logger
│   │   ├── constants/          permissions, status, uniqueConstraints
│   │   ├── middlewares/        authjwt, requirePermission, validate, error, rateLimit, httpLogger, sanitize
│   │   ├── services/           transaction, idempotency, audit, session, effectivePermissions
│   │   └── utils/              pagination, validation, dbErrors, user, httpError
│   └── cron/                   index.js (registro) + jobs/ *(al agregar)*
└── test/                       espejo 1:1 de src/ (nunca tests dentro de src/) + guardianes en test/common/
```

Al agregar Socket.IO, correo, tareas programadas o reportes, se crean `socket.js`, `services/mailerService.js`, `src/cron/` y `services/export.service.js` como los describe [`ARCHITECTURE.md`](ARCHITECTURE.md).

### Cliente

```text
client/src/
├── api/services/httpCliente.js    instancia única de axios con interceptores
├── api/requests/<módulo>Api.js    una función por endpoint
├── config.js                      nombre de la app (VITE_APP_NAME), radios, anchos
├── contexts/                      AuthContext, ConfirmContext (PascalCase)
├── hooks/                         useAuth, useCanDo, useServerList, useListFilters, useConfirm (camelCase)
├── layout/                        MainLayout (Header, Sidebar, MenuList, Decoration), MinimalLayout
├── routes/                        MainRoutes.jsx, AuthenticationRoutes.jsx, PrivateRoute, RequirePermission, ErrorBoundary
├── themes/                        palette.js (Mint de Dandelion, claro y oscuro), overrides, brandGradient
├── ui-component/                  cards/, extended/ (listados y diálogos), forms/ (campos), display/ (datos y estados), calendar/, charts/ (REUSE_CATALOG)
├── utils/                         constants.js, formatDate.js, idempotency.js
├── services/ToastService.js       showSuccess / showError
└── views/<área>/<módulo>/         <X>Page.jsx + components/<X>Dialog.jsx
```

Imports absolutos desde `src` (`paths` de `jsconfig.json` para el editor y el alias de `vite.config.js` para el build; `baseUrl` no se usa porque TypeScript 6 lo marca obsoleto): `import MainCard from 'ui-component/cards/MainCard'`. Una carpeta nueva de primer nivel en `src/` se agrega a `SRC_ROOTS` de `vite.config.js` y a `paths` de `jsconfig.json`.

## Comandos

### Raíz

```text
npm install             instala server/ y client/
npm run dev             servidor y cliente juntos (4001 y 3001)
npm run qa              servidor y cliente contra la BD <bd>_qa en 4002 y 3002, para pruebas funcionales (AGENT_ORCHESTRATION)
```

### Servidor

```text
npm ci                  instalar exactamente lo del lock (corre prisma generate)
npm run dev             nodemon server.js; en desarrollo aprovisiona la BD y corre el seed (DEC-037)
npm start               node server.js
npm test                jest (unitarios con mocks, sin BD)
npm run lint            eslint . (el CI lo exige)
npm run lint:fix
npx prisma db pull      después de aplicar una migración
npx prisma generate
npx prisma validate
npm run db:seed         catálogos idempotentes (páginas, permisos, estados)
npm run db:setup        bdtemplate.sql + migraciones pendientes + seed, a mano
```

### Cliente

```text
npm ci
npm run dev             Vite (puerto 3001); /api pasa por el proxy al servidor (4001)
npm test                vitest run (componentes y utilidades; carpeta test/)
npm run test:watch
npm run build
npm run preview
npm run lint
npm run prettier
```

## Variables de entorno

Cada proyecto tiene un `.env.template` versionado y un `.env` local que no se versiona.

### Servidor

| Variable | Uso | Nota |
| --- | --- | --- |
| `DATABASE_URL` | Conexión de Prisma y del aprovisionamiento | Única fuente de conexión. MySQL 8+ sin TLS: `?allowPublicKeyRetrieval=true`; con TLS: `?ssl=true` |
| `DB_AUTO_SETUP` | Aprovisionar la BD al arrancar | `true` por defecto fuera de producción; nunca corre en producción (DEC-037) |
| `DB_CONNECTION_LIMIT` | Tamaño del pool del adapter | `10` |
| `JWT_SECRET` | Firma del access token y clave del HMAC de recuperación | **Sin fallback**: el servidor no arranca si falta o tiene menos de 32 caracteres. Se genera solo en el primer arranque de desarrollo |
| `JWT_EXPIRES_IN` | Vida del access token | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Vida del refresh token | `7d`; un valor inválido hace fallar el arranque |
| `PORT`, `APP_NAME` | Puerto de la API; nombre del servicio en el health check (`<APP_NAME>-api`) | `4001`, `template` |
| `CORS_ORIGINS` | Orígenes permitidos, separados por coma | `http://localhost:3001` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`, `SEED_ADMIN_LASTNAME` | Primer usuario (perfil Administrador) de la primera clínica si no tiene usuarios | La contraseña se genera sola en el primer arranque de desarrollo |
| `SEED_PLATFORM_EMAIL`, `SEED_PLATFORM_PASSWORD` | Primer usuario de la plataforma (crea clínicas, ADR-0015) si la plataforma no tiene usuarios | Opcionales; la contraseña se genera sola en el primer arranque de desarrollo |
| `FILES_DIR` | Carpeta de los archivos subidos (adjuntos y foto de la mascota) | Ruta absoluta fuera de la carpeta de la aplicación; **se respalda junto con la base de datos**. En desarrollo el primer arranque escribe `server/storage`; si falta, el servidor usa esa ruta y la crea ([DEC-049](decisiones/DEC-049-almacenamiento-archivos.md)) |
| `BILLING_SECRETS_KEY`, `MESSAGING_SECRETS_KEY` | Llaves (32 bytes en base64) con que se cifran las credenciales del proveedor de facturación ([ADR-0017](adr/0017-billing.md)) y las de mensajería: el canal de los recordatorios y la cuenta de WhatsApp de cada clínica ([ADR-0018](adr/0018-reminders.md), [ADR-0023](adr/0023-conversations.md)) | Se generan solas en el primer arranque de desarrollo; en producción se fijan a mano y no cambian (cambiarlas deja ilegibles las credenciales guardadas) |
| `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Webhook de WhatsApp (`/api/app/whatsappWebhook`, [ADR-0023](adr/0023-conversations.md)): el secreto de la app de Meta con que se verifica la firma `X-Hub-Signature-256` y el token de la verificación de la suscripción | En desarrollo se generan solos (valores de prueba; el simulado no los necesita para la bandeja). En producción salen de la app de Meta (secreto de la app y el token que se escribe al configurar el webhook); sin el secreto, toda entrega responde 401. El webhook real exige la app publicada en una dirección **HTTPS pública** fija |
| `LOG_LEVEL` | Nivel de Winston | `http` en desarrollo, `info` en producción |
| `MAIL_*` | Nodemailer *(al agregar)* | |
| `NODE_ENV` | `production` en el despliegue | Oculta stacks y mensajes no clasificados; desactiva el aprovisionamiento |
| `CRON_<JOB>` | Horario de cada tarea programada, en UTC | Una variable por job, con valor por defecto en el código: `CRON_BILLING_RETRY`, `CRON_REMINDERS`, `CRON_ATTACHMENTS_CLEANUP` (`0 8 * * *`, las 3:00 en Colombia) |

### Cliente

Sin `client/.env`, el cliente usa los valores por defecto de `.env.template`.

| Variable | Uso |
| --- | --- |
| `VITE_API_URL` | Base de la API: `/api` (misma origen; en desarrollo la atiende el proxy de Vite) |
| `VITE_API_PROXY` | Destino del proxy de desarrollo (`http://localhost:4001`) |
| `VITE_APP_NAME` | Nombre en el sidebar, el login y el título de la pestaña; también el nombre de la app instalada |
| `VITE_PWA` | `true` activa la PWA en el build (service worker y manifiesto); por defecto `false` ([DEC-039](decisiones/DEC-039-pwa-opcional.md)) |
| `VITE_APP_SHORT_NAME` | Nombre corto bajo el ícono instalado; si falta, `VITE_APP_NAME` |
| `VITE_APP_BASE_NAME` | Base pública si la SPA no se sirve en `/` |

## Estilo

| | Servidor | Cliente |
| --- | --- | --- |
| Formato | Sin Prettier (no se reformatea el código existente) | Prettier: comillas simples, sin comas finales, 2 espacios, `printWidth` 140, LF |
| Lint | ESLint recommended; `_` o `...resto` para descartar a propósito | ESLint flat config (React + Prettier) |
| Code smells | `eslint-plugin-sonarjs` como advertencias ([DEC-034](decisiones/DEC-034-code-smells-sonarjs.md)) | Igual |
| Nombres de archivo | camelCase con sufijo de capa (`users.service.js`, `money.utils.js`) | Componentes, páginas y contextos en PascalCase; hooks, utils y API en camelCase ([DEC-031](decisiones/DEC-031-mayusculas-nombres-archivo.md)) |

## Despliegue

Un push a `main` con el CI en verde se publica solo en el VPS ([DEC-055](decisiones/DEC-055-despliegue-vps.md)). A mano, solo en una emergencia: `cd ~/apps/vet-schedule && bash scripts/deploy-vps.sh`.

- Servidor Linux con PM2 (`TZ` de la zona local solo para el proceso; la BD va en UTC, [DEC-009](decisiones/DEC-009-zona-horaria-utc.md)).
- El servidor Express sirve también el build de la SPA (`client/dist/`, si existe) y un fallback para rutas del cliente. Una ruta `/api/*` inexistente responde 404 JSON, nunca el HTML de la SPA.
- `GET /api/app/health` pública para el monitor ([DEC-030](decisiones/DEC-030-ci-health-check.md)).
- En producción nunca se corre `prisma db pull` ni `prisma migrate`: se aplican las migraciones pendientes con respaldo previo y se despliega el código.
