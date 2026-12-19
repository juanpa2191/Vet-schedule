// `npm run db:setup`: deja la BD al día (bdtemplate.sql + migraciones pendientes) y corre el seed.
// Es lo mismo que hace el servidor al arrancar en desarrollo con DB_AUTO_SETUP=true (DEC-037).
import "../src/bootstrap/loadEnv.js";
import { provisionDatabase } from "../src/bootstrap/dbProvision.js";

const run = async () => {
  await provisionDatabase({ databaseUrl: process.env.DATABASE_URL });
  if (process.argv.includes("--no-seed")) return;
  const { runSeed } = await import("../prisma/seed.js");
  const { prisma } = await import("../src/common/configs/prismaClient.js");
  try {
    await runSeed(prisma);
  } finally {
    await prisma.$disconnect();
  }
};

run().then(
  () => console.log("Base de datos lista."),
  (err) => {
    console.error(err.message);
    process.exit(1);
  }
);
