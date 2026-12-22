// Pruebas de aislamiento entre clínicas contra MySQL real (ADR-0015, decisión 3): `npm run test:isolation`.
// No corren con `npm test` (jest.config.js las ignora): necesitan DATABASE_URL de una base dedicada.
export default {
  testEnvironment: "node",
  roots: ["<rootDir>/test/isolation"],
  testMatch: ["**/*.int.test.js"],
  transform: {},
  setupFiles: ["<rootDir>/test/isolation/setupEnv.js"],
  // Arman la base desde cero (aprovisionador + seed) y hacen cientos de peticiones HTTP en serie.
  testTimeout: 120_000,
  maxWorkers: 1,
};
