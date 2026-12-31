# DEC-055 — Despliegue continuo en un VPS propio por SSH desde el CI

**Fecha:** 2026-12-30 · **Tipo:** Obligatoria · **ADR:** —

## Contexto

La app corre en un VPS (Ubuntu 24.04) compartido con otro proyecto, con su propio usuario de Linux, su base de datos y su proceso de PM2, detrás de Nginx. Se actualizaba a mano. Se adopta el mismo esquema del otro proyecto del VPS.

## Decisión

- **El despliegue sale del CI** (`.github/workflows/ci.yml`, job `deploy`): solo en un push a `main` y solo si pasan los jobs de BD, servidor y cliente. Entra por SSH como el usuario de la app (sin `sudo`), con una llave exclusiva de GitHub Actions, deja el clon en el commit que pasó el CI y corre `scripts/deploy-vps.sh`.
- **El script** respalda la BD y `FILES_DIR` (últimos 14 en `~/backups/veterinaria`), compila el cliente en carpeta aparte, instala el servidor, corre `npm run db:setup` (migraciones pendientes y seed), recarga PM2 y revisa `/api/app/health`.
- **Si algo falla**, vuelve al commit anterior (código, dependencias y build) y el job termina en error. **Las migraciones no se revierten**: queda el respaldo.
- **Un despliegue a la vez**, y en `main` una ejecución nueva no cancela la que está desplegando.

## Descartado

- **Compilar en el CI y copiar el resultado:** Prisma instala binarios de Linux que habría que subir o instalar igual en el VPS.
- **Desplegar con el usuario del otro proyecto:** un error de una app podría tocar la otra.

## Qué implica

- Una migración tiene que convivir con la versión anterior del código durante el cambio.
- Una variable nueva del servidor se agrega en `server/.env.template` y en el `server/.env` del VPS **antes** del push que la usa. Una `VITE_*` nueva se exporta en `scripts/deploy-vps.sh`.
- El recorrido del navegador (`e2e.yml`) es otro workflow: no frena el despliegue.
- Secretos del entorno `production` en GitHub: `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`; variables: `VPS_HOST`, `VPS_USER` y, si no es el 22, `VPS_PORT`.
- En el VPS, `~/.my.cnf` (permisos 600) con el usuario de la BD, para el respaldo.

## Dónde

`.github/workflows/ci.yml` (job `deploy`), `scripts/deploy-vps.sh`, `ecosystem.config.cjs`.
