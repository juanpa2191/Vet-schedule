# Patrón: operaciones asíncronas y efectos externos

**Cuándo:** algo tiene que pasar fuera de la petición o fuera de la BD: notificar en tiempo real, enviar un correo, subir un archivo, correr una tarea programada. La plantilla no trae colas ni workers; si el proyecto los agrega, es una decisión de arquitectura (ADR).

## Regla principal

**Ningún efecto externo dentro de una transacción.** Primero se confirma la operación; después se notifica. Si el efecto falla, no revierte lo confirmado: se registra en el log, sin garantía de entrega.

## Socket.IO

| Uso | Cómo | Referencia |
| --- | --- | --- |
| Evento para un usuario | `getIO().to(\`user:${useId}\`).emit(…)` | `permissions.service.js` (`update-permissions`), `notifications.service.js` |
| Refresco global sin datos | `getIO().emit("refresh-<módulo>", {})` desde el controller, después de que el service volvió | `profiles.controller.js` |
| Cerrar una sesión en vivo | Sala `session:<sid>`, al revocar | `session.service.js` |

Nunca `io.emit` con datos de un usuario: los recibe todo el mundo.

## Notificaciones en la aplicación

Tabla de notificaciones por usuario, con su evento en tiempo real. Cuando un acto importante (una transición) debe avisar a otros, el service devuelve lo necesario y el aviso se arma **después del commit** (un `<módulo>Notifications.service.js`), para los destinatarios que correspondan salvo el autor. Un aviso que debe llegar **una sola vez** por usuario y hecho lleva una clave natural (`not_key`) con `UNIQUE`: repetir el proceso no duplica.

## Correo

`sendEmail` de `common/services/mailerService.js`, **después** de la transacción. Si la respuesta no debe revelar nada (recuperación de contraseña), el envío va desacoplado de la respuesta (sin `await` sobre el SMTP) y con un piso de tiempo fijo, para no filtrar por temporización si la cuenta existe. Referencia: `forgotPassword` en `auth.service.js`.

## Archivos

El servidor guarda metadatos (`tbl_documents`) con autoría; dónde viven los bytes (almacenamiento externo o disco) se decide por proyecto. El servidor **no descarga URLs arbitrarias** (SSRF) ni borra archivos por un nombre recibido (path traversal).

## Tareas programadas

`server/src/cron/index.js`: agregar el job a `cronJobs` con `name`, `schedule` (UTC, desde una variable `CRON_<JOB>` con valor por defecto) y `handler`, en `cron/jobs/`. `server.js` los arranca, salvo en `development`; un script (`npm run cron:run <nombre>`) corre uno a mano.

- Un job que escribe sigue las mismas reglas que un endpoint: transacción de la utilidad, bloqueo y bitácora con un autor de sistema (`use_id` nulo).
- **Un job no hace transiciones de estado de negocio**: esas ocurren dentro del evento que las dispara ([`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md), regla 7).
- **Conciliación:** un job que recalcula valores derivados o verifica invariantes **reporta, no corrige** ([ADR-0004](../adr/0004-integridad-transaccional.md), decisión 11): notificación a quien tiene el permiso de recibir el informe, correo opcional a una lista configurada y log.
- Un job que avisa vencimientos puede correr también al arrancar y cuando cambia la regla que lo configura; la clave única del aviso evita duplicados.
