#!/usr/bin/env bash
# Despliegue en el VPS (DEC-055). Lo ejecuta el job "deploy" de .github/workflows/ci.yml por SSH, después
# de dejar el clon del servidor en el commit que pasó el CI. A mano, solo en una emergencia:
#   cd ~/apps/vet-schedule && bash scripts/deploy-vps.sh
#
# Pasos: respaldo de la BD y de los archivos → dependencias → build del cliente en carpeta aparte →
# migraciones y seed → recarga en PM2 → health check. Si algo falla y llega PREV_COMMIT, vuelve al commit
# anterior (código, dependencias y build). Las migraciones no se revierten: para eso queda el respaldo.
#
# Requisitos en el servidor (una vez): server/.env de producción (con FILES_DIR), ~/.my.cnf con el usuario
# de la BD y PM2. Todo va dentro de funciones: bash las lee completas antes de ejecutarlas, así el
# `git reset` de la vuelta atrás no cambia el script mientras corre.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PM2_APP="veterinaria"
BACKUP_DIR="$HOME/backups/veterinaria"
KEEP_BACKUPS=14
CODE_CHANGED=0

env_value() { grep -E "^$1=" "$APP_DIR/server/.env" | tail -n 1 | cut -d= -f2- | tr -d '[:space:]' || true; }

fail() { echo "ERROR: $1"; exit 1; }

prune() { # Conserva solo los últimos respaldos que cumplen el patrón.
  { find "$BACKUP_DIR" -maxdepth 1 -type f -name "$1" | sort -r || true; } | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
}

healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 3 "$1" > /dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}

rollback() {
  local code=$?
  trap - EXIT
  [[ "$code" -eq 0 ]] && exit 0
  set +e
  if [[ "$CODE_CHANGED" -eq 1 && -n "${PREV_COMMIT:-}" ]]; then
    echo "==> Falló el despliegue: vuelta al commit ${PREV_COMMIT:0:7}"
    pm2 logs "$PM2_APP" --lines 40 --nostream
    git reset --hard "$PREV_COMMIT"
    npm --prefix server ci --include=dev --no-audit --no-fund
    if [[ -d client/dist.prev ]]; then
      rm -rf client/dist
      mv client/dist.prev client/dist
    fi
    # El commit anterior puede no tener ecosystem.config.cjs (el primer despliegue).
    pm2 restart "$PM2_APP" --update-env
    pm2 save
    echo "Vuelta atrás hecha. Las migraciones no se revierten; respaldo en $BACKUP_DIR"
  fi
  exit "$code"
}

main() {
  cd "$APP_DIR"
  [[ -f server/.env ]] || fail "falta server/.env de producción."
  [[ -f "$HOME/.my.cnf" ]] || fail "falta ~/.my.cnf con el usuario de MySQL para el respaldo."

  local port db_url db_name files_dir stamp health_url
  port="$(env_value PORT)"
  health_url="http://127.0.0.1:${port:-4001}/api/app/health"
  db_url="$(env_value DATABASE_URL)"
  [[ -n "$db_url" ]] || fail "falta DATABASE_URL en server/.env."
  db_name="${db_url##*/}"
  db_name="${db_name%%\?*}"
  files_dir="$(env_value FILES_DIR)"
  [[ -n "$files_dir" ]] || fail "falta FILES_DIR en server/.env (DEC-049)."
  case "$files_dir" in
    "$APP_DIR" | "$APP_DIR"/*) fail "FILES_DIR no puede quedar dentro del código ($APP_DIR)." ;;
  esac

  export NODE_ENV=production
  export VITE_APP_BASE_NAME=/
  export VITE_API_URL=/api
  export VITE_PWA=true
  export VITE_APP_NAME="Historia Clínica Veterinaria"

  trap rollback EXIT
  echo "==> Desplegando commit $(git rev-parse --short HEAD)"

  # ---- 1. Respaldo de la BD y de los archivos (van juntos) ----
  stamp="$(date +%Y%m%d_%H%M%S)_$(git rev-parse --short HEAD)"
  mkdir -p "$BACKUP_DIR" "$files_dir"
  chmod 700 "$BACKUP_DIR"
  echo "==> Respaldo en $BACKUP_DIR ($stamp)"
  mysqldump --single-transaction --no-tablespaces "$db_name" | gzip > "$BACKUP_DIR/bd_$stamp.sql.gz"
  tar -czf "$BACKUP_DIR/archivos_$stamp.tar.gz" -C "$files_dir" .
  prune 'bd_*.sql.gz'
  prune 'archivos_*.tar.gz'

  # ---- 2. Build del cliente en carpeta aparte (la app sigue sirviendo el actual) ----
  CODE_CHANGED=1
  rm -rf client/dist.next client/dist.prev
  echo "==> Cliente"
  npm --prefix client ci --include=dev --no-audit --no-fund
  npm --prefix client run build -- --outDir dist.next --emptyOutDir

  # ---- 3. Servidor: dependencias, migraciones pendientes y seed ----
  echo "==> Servidor"
  npm --prefix server ci --include=dev --no-audit --no-fund
  npm --prefix server run db:setup

  # ---- 4. Cambiar el build y recargar ----
  [[ -d client/dist ]] && mv client/dist client/dist.prev
  mv client/dist.next client/dist
  echo "==> Recargando en PM2"
  pm2 startOrReload ecosystem.config.cjs --update-env

  # ---- 5. Health check ----
  echo "==> Health check en $health_url"
  healthy "$health_url" || fail "el health check no respondió."
  pm2 save
  rm -rf client/dist.prev
  echo "==> Despliegue OK ($(git rev-parse --short HEAD))"
}

main "$@"
