// Configuración del CLI de Prisma 7. La app no la usa: crea su cliente en src/common/configs/prismaClient.js.
import "./src/bootstrap/loadEnv.js";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL,
  },
  migrations: {
    seed: "node prisma/seed.js",
  },
});
