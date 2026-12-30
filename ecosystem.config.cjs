// Proceso de producción en el VPS (PM2). Lo usa scripts/deploy-vps.sh:
//   pm2 startOrReload ecosystem.config.cjs --update-env
// Las variables de la app van en server/.env; aquí solo NODE_ENV.
const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "veterinaria",
      cwd: path.join(__dirname, "server"),
      script: "server.js",
      env: { NODE_ENV: "production" },
      max_memory_restart: "1G",
      time: true,
    },
  ],
};
