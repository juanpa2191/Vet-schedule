# Estándar de manejo de errores

## Servidor

1. **El service lanza, el controller delega, el middleware responde.** El service lanza `new Error(msg)` con `.statusCode`; el controller hace `next(err)`; `common/middlewares/error.middleware.js` arma la respuesta. Ningún controller responde un error por su cuenta.
2. **`.statusCode` significa "mensaje curado".** Un error con `.statusCode` (o `.status`) se devuelve con su mensaje tal cual, así que el mensaje se escribe para el usuario final, en español. Un error sin código cae a 500 y en producción se reemplaza por un mensaje genérico. El middleware lee las dos propiedades (un middleware que lee solo `.status` convierte todo error de negocio en 500).
3. **Nunca `return { error }`** como resultado exitoso de un service.
4. **Errores de la BD:** no se capturan para traducirlos a mano. `error.middleware.js` y `common/utils/dbErrors.utils.js` ya traducen, con las formas reales que entrega el adapter:

   | Origen | Respuesta |
   | --- | --- |
   | Prisma `P2002` / MySQL `ER_DUP_ENTRY` (único duplicado) | 409, con el mensaje del índice en `uniqueConstraints.constants.js` ([DEC-036](../decisiones/DEC-036-mensajes-duplicado-unique.md)) |
   | Prisma `P2003` / FK inexistente | 400 |
   | Prisma `P2025` (registro no existe) | 404 |
   | Interbloqueo (`1213`, `P2034`, o `P2010` con `cause.originalCode: "1213"`) | 409 (reintento previo si la operación es idempotente) |
   | Espera de bloqueo agotada (`1205`) | 503 |
   | Sin conexión o sin conexiones (`P1001`, `P2024`, `ECONNREFUSED`) | 503 |

   El texto del driver nunca llega al cliente: trae valores, tablas e índices.
5. **Datos para actuar:** un error con estado explícito puede llevar `err.data`, y el middleware lo devuelve como `data`. Solo para que el cliente ofrezca una acción (por ejemplo, el registro existente en un duplicado), no para detalles internos.
6. **Stack:** solo fuera de producción.
7. **Logs:** nunca el `req.body` de una ruta que reciba contraseñas, tokens o códigos, ni en la rama de error.
8. **Códigos esperados por regla de negocio:** 400 regla incumplida, 403 sin permiso o acción prohibida sobre uno mismo, 404 inexistente, ya eliminado o fuera de alcance, 409 el estado actual no admite la acción, 422 clave de idempotencia reutilizada. El código de un duplicado detectado por el service se fija en una decisión del proyecto (recomendado: 409, igual que el detectado por la BD).
9. **Proceso:** `uncaughtException` y `unhandledRejection` se registran y cierran el proceso para que el gestor (PM2) lo reinicie limpio.

## Cliente

Dos capas que no se mezclan:

| Capa | Atrapa | Cómo |
| --- | --- | --- |
| Pantalla | Errores de la API (400, 403, 404, 409, 422…) | `try/catch` en la pantalla + `showError(err.response?.data?.message \|\| 'respaldo')` |
| `routes/ErrorBoundary.jsx` | Fallos de render y el 404 de rutas | `errorElement` en `MainRoutes.jsx` y `AuthenticationRoutes.jsx` |

- El interceptor de `httpCliente.js` maneja 401 (renueva la sesión una vez, con una sola renovación en vuelo), 403 (no cierra sesión), 409 (propaga el body) y 503 (reintenta una vez, con la misma `Idempotency-Key`). **No** muestra toasts: eso lo hace cada pantalla, para no duplicar mensajes.
- Sin `loader`/`action` de React Router, un error de axios nunca llega al `ErrorBoundary`: no se le agregan casos por código HTTP.
- `ErrorBoundary` nunca muestra el mensaje ni el stack de un error inesperado en producción, y recarga la página ante "Failed to fetch dynamically imported module" (despliegue nuevo con una pestaña vieja).
