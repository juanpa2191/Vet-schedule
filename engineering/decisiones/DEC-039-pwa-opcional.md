# DEC-039 — PWA opcional, activada con `VITE_PWA`

**Tipo:** Vigente · Base · **ADR:** —

## Contexto

Algunos proyectos que nacen de esta plantilla se usan sobre todo desde el celular y conviene poder instalarlos como aplicación (ícono en la pantalla de inicio, ventana propia, carga rápida). Otros no lo necesitan, y un service worker mal configurado deja a los usuarios en una versión vieja o guarda datos que no debe.

## Decisión

- **Opcional por proyecto:** `VITE_PWA=true` en el entorno del build del cliente (`client/.env` o el del servidor de despliegue) la activa. Por defecto está apagada: sin service worker ni manifiesto.
- **`vite-plugin-pwa`** (dependencia de desarrollo) genera el service worker (Workbox) y el manifiesto en el build. Apagada, el plugin queda deshabilitado y `registerPwa()` (`client/src/services/pwa.js`) no hace nada.
- **Solo la aplicación va a caché**, nunca la API: se precargan JS, CSS, HTML, imágenes y fuentes; `/api/*` queda fuera de la navegación de respaldo y no se guarda. Los datos dependen de la sesión y los permisos, y siempre se piden al servidor. Sin conexión, la aplicación abre pero no muestra datos.
- **Actualización con aviso** (`registerType: 'prompt'`): cuando hay una versión nueva, un aviso ofrece actualizar y el usuario decide cuándo. Nunca se recarga sola, para no perder un formulario a medio llenar.
- **Encabezados del servidor** (`app.js`): `assets/` (con huella en el nombre) se guarda un año (`immutable`); `index.html`, `sw.js` y el manifiesto van con `no-cache`, para que una versión nueva llegue en la siguiente visita.
- **Íconos:** `client/public/pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png` (logo dentro de la zona segura, fondo blanco) y `apple-touch-icon-180x180.png`, generados desde `images/logo.svg`. Si el proyecto cambia el logo, se regeneran (misma licencia que el logo, [DEC-038](DEC-038-dandelion-base-visual.md)).
- Nombre instalado: `VITE_APP_NAME`; nombre corto bajo el ícono: `VITE_APP_SHORT_NAME`. Color de tema: `#0277BD` (`primary.main`).

## Descartado

- **PWA siempre activa:** obliga a todos los proyectos a convivir con el ciclo de vida del service worker aunque no lo necesiten.
- **Caché de la API para uso sin conexión:** mostraría datos de otro usuario o con permisos vencidos en un equipo compartido. Si un proyecto necesita trabajar sin conexión, es una decisión de arquitectura propia (ADR).
- **Actualización automática (`autoUpdate`):** recarga la página en medio de un formulario.

## Qué implica

- Activarla es un cambio de configuración, no de código: `VITE_PWA=true` y `npm run build`.
- En desarrollo (`npm run dev`) el service worker no se registra: se prueba con el build servido por el servidor (`npm run build` en `client/` y `npm start` en `server/`).
- Se verifica: el service worker activo, el manifiesto sin errores de instalabilidad y ninguna entrada de `/api` en Cache Storage (Chrome DevTools → Application).

## Dónde

`client/vite.config.js` (`pwa`) · `client/src/services/pwa.js` · `client/src/main.jsx` · `client/public/*.png` · `client/index.html` · `server/app.js` (encabezados de caché)
