// Recorrido de la aplicación en un navegador real (Chromium). El servidor sirve el build del cliente
// en el mismo origen (server/app.js), así que la base es la del servidor: http://localhost:4000.
// Los archivos de tests/ corren en orden y en un solo worker: cada uno deja en .state/ lo que el
// siguiente necesita (las clínicas creadas y sus contraseñas de prueba).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:4000',
    // Como un usuario en Colombia: fechas en español y la hora de Bogotá (la zona de las clínicas).
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'on',
    acceptDownloads: true,
    actionTimeout: 15_000,
    navigationTimeout: 30_000
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }]
});
