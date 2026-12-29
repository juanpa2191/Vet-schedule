import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Imports absolutos desde src (FRONTEND_STANDARD, regla 2): `import MainCard from 'ui-component/cards/MainCard'`.
const SRC_ROOTS = ['api', 'config', 'contexts', 'hooks', 'layout', 'routes', 'services', 'themes', 'ui-component', 'utils', 'views'];

// PWA opcional (DEC-039): VITE_PWA=true la activa. Apagada, el plugin queda deshabilitado (no genera
// service worker ni manifiesto) y `registerPwa` no hace nada.
const pwa = (env) =>
  VitePWA({
    disable: env.VITE_PWA !== 'true',
    registerType: 'prompt',
    injectRegister: false,
    includeAssets: ['favicon.png', 'apple-touch-icon-180x180.png', 'images/*.svg'],
    manifest: {
      name: env.VITE_APP_NAME || 'Historia Clínica Veterinaria',
      short_name: env.VITE_APP_SHORT_NAME || env.VITE_APP_NAME || 'Historia Clínica Veterinaria',
      description: env.VITE_APP_DESCRIPTION || '',
      lang: 'es',
      display: 'standalone',
      theme_color: '#0277BD',
      background_color: '#ffffff',
      icons: [
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    },
    workbox: {
      // Solo la aplicación (JS, CSS, HTML, imágenes, fuentes). La API nunca se guarda en caché: son
      // datos con permisos y sesión, y se piden siempre al servidor.
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      navigateFallback: 'index.html',
      navigateFallbackDenylist: [/^\/api\//],
      cleanupOutdatedCaches: true,
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
    }
  });

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), pwa(env)],
    base: env.VITE_APP_BASE_NAME || '/',
    resolve: {
      alias: [{ find: new RegExp(`^(${SRC_ROOTS.join('|')})(/|$)`), replacement: `${path.resolve(__dirname, 'src')}/$1$2` }]
    },
    server: {
      port: 3001,
      strictPort: true,
      // En desarrollo, /api va al servidor: misma origen, cookies httpOnly sin CORS.
      proxy: { '/api': { target: env.VITE_API_PROXY || 'http://localhost:4001', changeOrigin: false } }
    },
    preview: { port: 3001 },
    build: { chunkSizeWarningLimit: 1500 },
    // Tests del cliente (TESTING_STANDARD, "Cliente"): carpeta espejo test/ de src/, con jsdom.
    test: {
      environment: 'jsdom',
      include: ['test/**/*.test.{js,jsx}'],
      setupFiles: ['test/setup.js'],
      css: false,
      testTimeout: 15000
    }
  };
});
