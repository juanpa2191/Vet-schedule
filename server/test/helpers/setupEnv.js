// Entorno fijo para los tests: unitarios con mocks, sin BD real ni .env (TESTING_STANDARD).
import os from "node:os";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "secreto-de-pruebas-con-mas-de-32-caracteres-123";
process.env.DATABASE_URL = "mysql://test:test@localhost:3306/bd_test";
process.env.JWT_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_EXPIRES_IN = "7d";
process.env.CORS_ORIGINS = "http://localhost:3000";
// Webhook de WhatsApp (ADR-0023): valores fijos de prueba.
process.env.WHATSAPP_APP_SECRET = "secreto-de-la-app-de-meta-de-pruebas";
process.env.WHATSAPP_VERIFY_TOKEN = "token-de-verificacion-de-pruebas";
// Archivos subidos (DEC-049): una carpeta temporal por proceso, nunca server/storage.
process.env.FILES_DIR = path.join(os.tmpdir(), `vet-files-test-${process.pid}`);
