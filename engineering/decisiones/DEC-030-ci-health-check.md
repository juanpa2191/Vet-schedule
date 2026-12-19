# DEC-030 — Integración continua con npm ci y health check público

**Tipo:** Obligatoria · Base · **ADR:** — (infraestructura)

## Contexto

Sin CI, los tests, el lint y el build se corrían a mano. Los lockfiles no coincidían con el gestor fijado por Volta ni con el que usa el servidor de despliegue, y uno estaba fuera de git. No había forma de preguntar al servidor si está vivo y llega a la BD.

## Decisión

- **CI en GitHub Actions** (`.github/workflows/ci.yml`), en cada push y PR a `main` y `develop`, y a mano:
  - Servidor: `npm ci`, `prisma validate`, `npm run lint`, `npm test`.
  - Cliente: `npm ci`, `npm run lint` (falla con errores, no con avisos), `npm run build`.
  - Base de datos: [DEC-035](DEC-035-ci-migraciones-prisma.md).
- **Gestor de paquetes: npm**, con `npm ci` sobre los `package-lock.json` versionados, igual que el servidor de despliegue. Node, el del campo `volta` de cada `package.json`.
- **Health check** `GET /api/app/health` (área `app`), **pública**: no recibe parámetros, no expone datos ni ejecuta acciones. **200** `{ status: "ok", service: "<proyecto>-api", database: "ok" }` si la BD contesta `SELECT 1` en 3 s; **503** con `status: "error"`, `database: "down"` si no. Atiende `HEAD`, lleva `Cache-Control: no-store`; el motivo del fallo va solo al log.

## Descartado

- **Un health que solo diga "proceso vivo":** el proceso puede estar arriba con la BD caída.
- **Devolver versión, uptime o el error:** información para un atacante que el monitor no necesita.
- **Mezclar gestores** (Yarn en local, npm en el servidor): instalaciones distintas.

## Qué implica

- Una dependencia se agrega con `npm install` y se versiona el lock. Si no coincide con `package.json`, el CI falla en `npm ci`.
- Un PR a una rama principal debe pasar el CI.
- Pendiente típico: protección de ramas y monitor externo del health.
