// Entorno fijo para los tests: unitarios con mocks, sin BD real ni .env (TESTING_STANDARD).
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "secreto-de-pruebas-con-mas-de-32-caracteres-123";
process.env.DATABASE_URL = "mysql://test:test@localhost:3306/bd_test";
process.env.JWT_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_EXPIRES_IN = "7d";
process.env.CORS_ORIGINS = "http://localhost:3000";
