# Recorrido en el navegador (Playwright)

Pruebas de punta a punta en Chromium contra la app real: el servidor sirve el build del cliente en
el mismo origen (`http://localhost:4000`) y usa una base MySQL. No reemplazan los tests unitarios ni
las pruebas de aislamiento de `server/test/isolation/`: recorren las pantallas como una persona.

## Qué cubre

Los archivos de `tests/` corren en orden, en un solo worker; cada uno deja en `.state/` lo que el
siguiente necesita (las clínicas creadas y sus contraseñas de prueba).

| Archivo | Qué recorre |
| --- | --- |
| `01-platform.spec.js` | Usuario de la plataforma: crea las clínicas A y B con su primer administrador, lee la contraseña temporal, edita una clínica, suspende y reactiva otra |
| `02-clinic-a-admin.spec.js` | Primer ingreso del administrador de A (el cambio de la contraseña temporal no se puede saltar), un veterinario con tarjeta profesional y firma, un perfil con permisos, un propietario con la autorización de datos (Ley 1581) y una mascota con su ficha |
| `03-clinic-a-vet.spec.js` | La veterinaria de A: consulta (crear, cerrar y firmar, corregir), consulta con próximo control que agenda la cita al cerrarse, vacunación, fórmula con descarga del PDF, y la agenda (agendar, confirmar, reprogramar, cancelar, atender) |
| `04-isolation.spec.js` | El administrador de B no ve propietarios, mascotas, citas ni usuarios de A; A no ve el propietario que crea B |
| `05-seed-admin.spec.js` | El administrador sembrado de la primera clínica (`SEED_ADMIN_*`) entra y ve solo su clínica |
| `06-inventory.spec.js` | Inventario de A: la administradora crea un producto vacuna ligado al catálogo y un medicamento, registra una entrada con dos lotes, ve las alertas (listado e inicio), registra una salida y una baja, y no puede anular la entrada ya consumida; la veterinaria vacuna eligiendo el lote del inventario y al cerrar se descuenta una dosis |
| `07-billing.spec.js` | Caja de A (ADR-0017): la administradora crea un servicio y un producto de venta, abre su turno, cobra desde la ficha de la mascota la consulta cerrada y el producto (efectivo con cambio), descarga el recibo, hace una nota crédito de devolución que vuelve al inventario, cierra el turno con el arqueo y revisa la configuración de facturación |
| `11-dewormings.spec.js` | Desparasitación de A (ADR-0021): la administradora crea un antiparasitario con un lote; la veterinaria desparasita con ese lote (interna, 1 tableta), la guarda y la cierra en un paso, el stock baja y la ficha muestra la sección; la revisión de recordatorios crea el aviso de la próxima desparasitación con el envío simulado; la administradora descarga el carnet de vacunas y desparasitación en PDF desde la ficha |
| `12-waiting-room.spec.js` | Sala de espera de A (ADR-0022): la administradora agenda una cita para hoy (marcada fuera de horario, para no depender del día ni de la hora del CI; cerca de la medianoche de Bogotá esas pruebas se saltan), la marca "Llegó" y la ve en "En sala" con la hora de llegada, la deshace; registra una llegada sin cita urgente, ve la tarjeta del inicio, la atiende desde la sala (abre la consulta) y la ve "En atención"; la cita de hoy llega y "se fue" (se cancela con el motivo prellenado) |
| `13-attachments.spec.js` | Adjuntos de A (ADR-0020): la veterinaria abre la desparasitación cerrada (archivo 11), sube una foto PNG (el navegador la reduce a JPEG) y un PDF generados en el test, los ve en la galería, abre la foto en el visor y el PDF en una pestaña nueva (pedido con la sesión, con `nosniff`), anula el PDF con motivo y ve las líneas "Adjunto agregado" y "Adjunto anulado" en el historial; en la ficha ve la sección Archivos (con los anulados) y sube la foto de la mascota, que sale en la ficha y en el listado; con la sesión de B, la API responde 404 al listar, descargar, pedir la foto y anular lo de A |
| `14-conversations.spec.js` | Bandeja de WhatsApp de A (ADR-0023) con el proveedor simulado: la administradora conecta el número en Datos de la clínica; simula un mensaje del celular de la propietaria del archivo 02 (queda ligado a ella y a su mascota) y lo contesta ("Entregado"); un número desconocido queda en "Sin identificar" y se liga; cerrar y reabrir; un mensaje de hace dos días entra por el webhook firmado con `WHATSAPP_APP_SECRET` y la conversación queda con la ventana de 24 horas cerrada (caja bloqueada; la plantilla "Retomar la conversación" sale solo ligada a la propietaria, que autorizó WhatsApp); la ficha del propietario lleva a su conversación; la bandeja en 375 px (lista y conversación en pantallas separadas); con la sesión de B, la pantalla no muestra nada de A y la API responde 404 |

Cada pantalla importante queda en `screenshots/` (página completa, con nombre descriptivo). El
reporte HTML queda en `playwright-report/` y las trazas de los fallos en `test-results/`. En el CI
(`.github/workflows/e2e.yml`) las tres carpetas se suben como el artefacto `e2e-recorrido`.

## Correrlo en local

1. MySQL en marcha y `server/.env` con `DATABASE_URL` (ver el `README.md` de la raíz). Mejor una base
   aparte, porque el recorrido crea clínicas y datos de prueba.
2. Build del cliente y servidor arrancado (sirve `client/dist` en el puerto 4000):

   ```bash
   cd client && npm run build
   cd ../server && npm run dev
   ```

3. En otra terminal, con las credenciales sembradas de `server/.env`:

   ```bash
   cd e2e
   npm install
   npx playwright install chromium
   export SEED_PLATFORM_EMAIL=... SEED_PLATFORM_PASSWORD=... SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=...
   npx playwright test
   npx playwright show-report playwright-report
   ```

Con `npm run dev` en la raíz el cliente de Vite corre en el puerto 3000: para usarlo,
`E2E_BASE_URL=http://localhost:3000 npx playwright test`.

El recorrido se puede repetir contra la misma base: los nombres llevan un sufijo por corrida.

Límite de intentos por IP (`authRateLimit`, 10 fallos cada 15 minutos): además de los inicios de
sesión fallidos, cuenta la renovación sin sesión que la app hace cada vez que se abre sin estar
dentro (`POST /api/auth/refresh` → 401). Por eso cada archivo abre la app una sola vez, cambia de
usuario cerrando sesión sin recargar, y el intento con la clínica suspendida va por la API. Si se
repite el recorrido varias veces seguidas, esperar 15 minutos o reiniciar el servidor (el límite
vive en memoria). Anotado en `engineering/debt/TECHNICAL_DEBT.md`.

Webhook de WhatsApp (`14-conversations.spec.js`): la entrega del mensaje viejo se firma con
`WHATSAPP_APP_SECRET`. El test la toma del entorno (el workflow la define) o, en local, de
`server/.env` (el aprovisionador de desarrollo la genera); sin ninguna de las dos, esa prueba se salta.

Límite general de `/api` (1000 peticiones cada 5 minutos por IP, DEC-011): el recorrido completo
lo supera, así que el workflow lo sube con `API_RATE_LIMIT=5000`. Para correrlo en local, definir
esa misma variable al arrancar el servidor. En desarrollo y producción no se define.
