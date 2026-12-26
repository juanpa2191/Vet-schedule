// Entorno de las pruebas de aislamiento entre clínicas (ADR-0015, decisión 3). A diferencia de los
// unitarios (test/helpers/setupEnv.js), estas pruebas usan un MySQL real: DATABASE_URL viene del entorno
// y la base que nombra SE BORRA Y SE CREA DE NUEVO en cada corrida.
import os from "node:os";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "secreto-de-aislamiento-con-mas-de-32-caracteres-123";
process.env.JWT_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_EXPIRES_IN = "7d";
process.env.CORS_ORIGINS = "http://localhost:3000";
process.env.SEED_ADMIN_EMAIL = "admin@aislamiento.test";
process.env.SEED_ADMIN_PASSWORD = "Admin12345";
process.env.SEED_PLATFORM_EMAIL = "plataforma@aislamiento.test";
process.env.SEED_PLATFORM_PASSWORD = "Plataforma12345";
// Webhook de WhatsApp (ADR-0023): valores fijos de prueba.
process.env.WHATSAPP_APP_SECRET = "secreto-de-la-app-de-meta-de-pruebas";
process.env.WHATSAPP_VERIFY_TOKEN = "token-de-verificacion-de-pruebas";
// Archivos subidos (DEC-049): una carpeta temporal por corrida, nunca server/storage.
process.env.FILES_DIR = path.join(os.tmpdir(), `vet-files-isolation-${process.pid}`);
// Pocas conexiones: las pruebas corren en serie.
process.env.DB_CONNECTION_LIMIT = "5";

const url = process.env.DATABASE_URL;
if (!url || !url.trim()) {
  throw new Error(
    "Las pruebas de aislamiento necesitan DATABASE_URL con una base dedicada, que se borra en cada corrida. " +
      'Ejemplo: DATABASE_URL="mysql://root:root@127.0.0.1:3306/vet_isolation?allowPublicKeyRetrieval=true" npm run test:isolation'
  );
}

// Protección: la base se borra entera. Solo se acepta un nombre que diga "isolation", para que una
// DATABASE_URL de desarrollo (veterinaria_dev) nunca termine borrada por error.
const database = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
if (!/isolation/i.test(database)) {
  throw new Error(
    `La base "${database}" de DATABASE_URL no parece dedicada a estas pruebas: se borra en cada corrida. ` +
      'Usa una base cuyo nombre contenga "isolation" (por ejemplo vet_isolation).'
  );
}
