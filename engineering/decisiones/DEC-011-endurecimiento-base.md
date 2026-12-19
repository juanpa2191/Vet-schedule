# DEC-011 — Endurecimiento base del servidor y del cliente

**Tipo:** Obligatoria · Base · **ADR:** [0001](../adr/0001-seguridad-autenticacion.md)

## Decisión

- **`app.js` monta, en este orden:** `helmet` → logger HTTP (sin body) → CORS con allowlist (`cors.config.js`, la misma que usa Socket.IO) → body parsers → `cookie-parser` → `compression` → limpieza de entrada → subida de archivos → estáticos de la SPA → rate limit → `/api` → 404 JSON de `/api` → fallback de la SPA → manejador de errores (`createErrorMiddleware`) al final.
- **Rate limit general** de `/api/*` por IP con un tope holgado para el uso normal (referencia: 1000 peticiones cada 5 minutos; con 50 se bloqueaba a usuarios legítimos que comparten IP). El límite estricto es el de autenticación ([DEC-003](DEC-003-login-bloqueo-progresivo.md)). Quien cambie un tope registra el valor en una ficha nueva.
- **Socket.IO** autenticado con el JWT de sesión en el handshake, con el mismo chequeo de sesión viva y usuario activo.
- **Proceso:** `uncaughtException` y `unhandledRejection` se registran y cierran el proceso; PM2 lo reinicia limpio.
- **Arranque:** falla sin `JWT_SECRET`; verifica el catálogo de estados ([DEC-025](DEC-025-estados-clave-simbolica.md)); prueba la conexión a la BD.
- **Endpoints que no se ofrecen:** descargar URLs arbitrarias desde el servidor (SSRF) y borrar archivos por un nombre recibido (path traversal).
- **Cliente:** sin scripts de terceros en `index.html` que el proyecto no haya pedido.

## Descartado

- **Quitar el rate limit general:** deja `/api` sin freno ante un cliente que repite peticiones.
- **Contar por usuario en vez de por IP:** evaluable más adelante.

## Dónde

`server/app.js` · `server/server.js` · `server/socket.js` · `common/middlewares/rateLimit.middleware.js` · `common/configs/cors.config.js`
