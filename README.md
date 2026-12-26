# Historia Clínica Veterinaria (sobre la plantilla Dandelion + Node)

App web de historia clínica veterinaria (propietarios, mascotas, consulta, vacunación, fórmula médica y agenda). El alcance de la v1, los ADR propuestos y el orden de construcción están en [`docs/plan-v1.md`](docs/plan-v1.md).

Sale de la plantilla `template-react-node`: **cliente** React 19 + Vite + MUI 7 con el diseño de Dandelion Pro, **servidor** Express + Prisma + MySQL, y el **sistema de ingeniería** en [`engineering/`](engineering/README.md) con las reglas que todo cambio sigue.

Trae lista la base de seguridad: login con sesiones en cookies httpOnly, usuarios, perfiles, permisos por perfil y por usuario, menú según permisos, bitácora, transacciones con bloqueo, idempotencia, modo claro/oscuro, health check, lint, tests y CI.

## Primera instalación

Todo lo necesario para instalar está en este repositorio. Lo que **no** se sube (lo excluye `.gitignore`) se genera solo:

| No está en el repositorio | Lo crea |
| --- | --- |
| `node_modules/` | `npm install` |
| `server/.env` (conexión a la BD y secretos) | El primer `npm run dev` del servidor, desde `server/.env.template` |
| La base de datos, sus tablas y el usuario administrador | El servidor al arrancar en desarrollo ([DEC-037](engineering/decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)) |
| `client/dist/`, `server/logs/` | `npm run build` y el servidor |

### 1. Instalar en la máquina (una vez)

| Programa | Versión | Para qué |
| --- | --- | --- |
| Git | cualquiera reciente | Clonar el repositorio |
| Node.js | 20.19 o superior; recomendado **24** (el que fija Volta en los `package.json`) | Servidor y cliente. Trae npm |
| npm | 10 o superior | Instalar dependencias |
| MySQL | 8 o superior, en marcha | Base de datos. Hace falta un usuario que pueda **crear bases** |

Los puertos **3000** (cliente) y **4000** (servidor) deben estar libres. Solo para trabajar con un agente de IA: Python 3 y las skills de [`engineering/README.md`](engineering/README.md), "Requisitos".

### 2. Clonar e instalar

```bash
git clone <url-del-repositorio> mi-proyecto
cd mi-proyecto
npm install          # instala server/ y client/
```

### 3. Conectar la base de datos

```bash
npm run dev          # primer arranque: crea server/.env y se detiene porque la clave de MySQL es de ejemplo
```

Edita **solo** `DATABASE_URL` en `server/.env` con tu usuario, clave y el nombre de base que quieras (no hace falta crearla):

```env
DATABASE_URL=mysql://USUARIO:CLAVE@localhost:3306/NOMBRE_BD?allowPublicKeyRetrieval=true
```

Los caracteres especiales de la clave van codificados en URL (`@` → `%40`, `#` → `%23`). Al guardar, el servidor se reinicia solo, crea la base, aplica el esquema y las migraciones, y crea el usuario administrador.

### 4. Entrar

Abre <http://localhost:3000>. El usuario y la contraseña del administrador están en `server/.env`:

```env
SEED_ADMIN_EMAIL=admin@template.local
SEED_ADMIN_PASSWORD=<generada al azar>
```

Cámbiala desde la aplicación después del primer ingreso. Si algo falla, el mensaje del servidor en la terminal dice qué falta.

Ese usuario administra la primera clínica. Para crear más clínicas se entra con el usuario de la plataforma ([ADR-0015](engineering/adr/0015-multiClinic.md)), también en `server/.env`:

```env
SEED_PLATFORM_EMAIL=plataforma@template.local
SEED_PLATFORM_PASSWORD=<generada al azar>
```

Si tu `server/.env` es anterior y no tiene esas dos líneas, agrégalas con una contraseña tuya (mínimo 8 caracteres, con letras y números) y reinicia el servidor.

## Uso diario

```bash
npm run dev          # desde la raíz: servidor y cliente juntos
```

O por separado, en dos terminales: `cd server && npm run dev` (http://localhost:4000/api) y `cd client && npm run dev` (http://localhost:3000). El cliente no necesita `.env`.

### Archivos subidos

Los adjuntos de la historia clínica y la foto de la mascota se guardan en la carpeta de `FILES_DIR` ([DEC-049](engineering/decisiones/DEC-049-almacenamiento-archivos.md)). En desarrollo es `server/storage/` (fuera de git): el primer arranque la escribe en `server/.env` y, si tu `.env` es anterior y no tiene la línea, el servidor usa esa misma carpeta.

### WhatsApp de la clínica

La bandeja de WhatsApp ([ADR-0023](engineering/adr/0023-conversations.md)) funciona hoy con el **proveedor simulado**: en Datos de la clínica, sección WhatsApp, se conecta el número en un clic, y en la pantalla WhatsApp el botón "Simular mensaje del propietario" crea un mensaje entrante (solo fuera de producción). Ningún mensaje sale a WhatsApp. El primer arranque de desarrollo escribe en `server/.env` los valores de prueba de `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN`; si tu `.env` es anterior y no los tiene, el webhook responde 401 a toda entrega (la bandeja y el simulado siguen funcionando).

## Despliegue: archivos y respaldo

- En producción, `FILES_DIR` es una ruta absoluta **fuera de la carpeta de la aplicación** (por ejemplo `/var/lib/veterinaria/archivos`), que un despliegue no borra, con permisos solo para el usuario que corre el servidor.
- **Se respalda junto con la base de datos, a la misma hora.** Un respaldo de la base sin la carpeta pierde los archivos (la app los mostrará como "Archivo no disponible."); uno de la carpeta sin la base deja archivos sin fila, que la tarea `attachments-cleanup` borra a las 24 horas.
- La tarea `attachments-cleanup` corre a las 8:00 UTC (3:00 en Colombia); el horario se cambia con `CRON_ATTACHMENTS_CLEANUP`.

## Despliegue: WhatsApp real

- Meta entrega los mensajes al webhook `https://<dominio>/api/app/whatsappWebhook`: la app tiene que estar publicada en una dirección **HTTPS pública** fija (pregunta D de [ADR-0023](engineering/adr/0023-conversations.md)).
- `WHATSAPP_APP_SECRET` es el secreto de la app de Meta y `WHATSAPP_VERIFY_TOKEN` el token que se escribe al suscribir el webhook en Meta; los dos van en `server/.env` de producción, nunca los generados de desarrollo.
- El adaptador real (Cloud API de Meta o un intermediario) aún no existe: espera las preguntas A a D del ADR y el trámite de Tech Provider con Meta.

## Comandos útiles

| Dónde | Comando | Qué hace |
| --- | --- | --- |
| `server/` | `npm test` / `npm run lint` | Tests unitarios (sin BD) y lint |
| `server/` | `npm run db:setup` | Aplica esquema, migraciones pendientes y seed a mano |
| `server/` | `npx prisma db pull` | Actualiza `schema.prisma` después de una migración nueva |
| `client/` | `npm test` | Tests de componentes y utilidades (Vitest) |
| `client/` | `npm run lint` / `npm run build` | Lint y build de producción (`client/dist`, lo sirve el servidor) |
| `client/` | `VITE_PWA=true npm run build` | Build con PWA: la app se puede instalar en el celular o el escritorio ([DEC-039](engineering/decisiones/DEC-039-pwa-opcional.md)). También se activa con `VITE_PWA=true` en `client/.env` |
| raíz | `npm run qa` | Servidor y cliente contra una BD aparte (`<bd>_qa`) en los puertos 4001 y 3001, para pruebas funcionales sin tocar los datos de desarrollo ([`AGENT_ORCHESTRATION`](engineering/AGENT_ORCHESTRATION.md)) |

## Agregar un módulo

Sigue [`engineering/AGENT_WORKFLOW.md`](engineering/AGENT_WORKFLOW.md) y copia la forma del módulo de referencia `security/profiles`:

1. Migración `database/migrations/NNNN_*.sql` (tabla) y otra con su página y permisos; `npx prisma db pull`.
2. Permisos en `server/src/common/constants/permissions.constants.js` y `server/prisma/seed.js`.
3. Servidor: `server/src/modules/<área>/<módulo>/` (routes, validation, controller, service) y montarlo en `main.routes.js`.
4. Cliente: `client/src/api/requests/<módulo>Api.js`, `client/src/views/<área>/<módulo>/` y la ruta en `routes/MainRoutes.jsx` (el menú sale solo de la BD).

Detalle: [`engineering/standards/CRUD_STANDARD.md`](engineering/standards/CRUD_STANDARD.md).

## Usarla en otro proyecto

Copia la carpeta (o clónala: `.gitignore` ya deja fuera `node_modules`, `.env`, `dist` y `logs`) y sigue [`engineering/README.md`](engineering/README.md), "Cómo usar esta plantilla en un proyecto nuevo". Los recursos gráficos de Dandelion requieren la licencia de Dandelion Pro de cada proyecto ([DEC-038](engineering/decisiones/DEC-038-dandelion-base-visual.md)).

## Estructura

```text
client/        React + Vite (diseño Dandelion)
server/        Express + Prisma
database/      bdtemplate.sql + migrations/
engineering/   reglas, estándares, ADR, decisiones, deuda
.github/       CI
```
