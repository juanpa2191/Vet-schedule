# DEC-049 — Archivos subidos en `FILES_DIR`, detrás de `fileStorage.service`

**Fecha:** 2026-12-25 · **Tipo:** Obligatoria · **ADR:** [0020](../adr/0020-attachments.md)

## Contexto

Los adjuntos de la historia clínica y la foto de la mascota son fotos y PDF de varios MB. En la base de datos (como la firma de 200 KB) la harían crecer rápido y cada lectura cargaría el archivo entero en memoria. Juan aprobó el 2026-12-25 guardarlos en el disco del servidor y subirlos con `multer` (ADR-0020, preguntas A y B).

## Decisión

- **Carpeta `FILES_DIR`**, fuera de la carpeta de la aplicación y fuera de git (en desarrollo, `server/storage/`, que agrega el aprovisionador de `.env`; si falta la variable, el servidor usa esa ruta y la crea). En producción, una ruta que un despliegue no borra (por ejemplo `/var/lib/veterinaria/archivos`).
- **Todo acceso pasa por `server/src/common/services/fileStorage.service.js`** (guardar, leer, saber si existe, borrar, listar para la limpieza). Ningún módulo usa `fs` sobre `FILES_DIR`. El puerto permite cambiar el adaptador de disco por uno compatible con S3 sin tocar los módulos.
- **Ruta generada por el servidor:** `<cli_id>/<año>/<mes>/<att_id>`, sin extensión y sin nada que venga del usuario. El servicio rechaza una clave con `..`, una ruta absoluta o caracteres fuera de `[a-z0-9-/]`, y verifica que la ruta final quede dentro de `FILES_DIR`.
- **Escritura atómica:** un nombre temporal en la misma carpeta y después `rename`; un archivo a medias nunca queda con su nombre final. La fila se escribe después del archivo; si la transacción falla, el archivo se borra. La tarea `attachments-cleanup` borra los archivos de más de 24 horas sin fila.
- **Nunca como estáticos:** se sirven solo por un endpoint que busca la fila con el alcance de clínica y responde con `nosniff`, `Cache-Control: private, no-store`, `Content-Disposition` con el nombre limpio y `Content-Security-Policy: sandbox`.
- **Tipo por el contenido** (cabecera del archivo), nunca por la extensión ni por el `Content-Type` del navegador. Hasta 10 MB por archivo, cortado por `multer` en memoria antes de leer todo.
- **Se anula, no se borra:** un adjunto anulado conserva su archivo. El borrado físico queda con el pendiente legal de supresión de datos.
- **Respaldo:** `FILES_DIR` se respalda junto con la base de datos (README, "Despliegue").

## Descartado

- Guardar los archivos en `mediumblob`: base pesada, respaldos lentos y lecturas en memoria (ADR-0020, "Alternativas").
- Servirlos como estáticos con una URL difícil de adivinar: el enlace abriría el archivo sin sesión ni permiso.
- Nombrar el archivo con el nombre original o su extensión: la ruta dependería de lo que manda el usuario.

## Qué implica

- La CSP de la app (helmet, `server/app.js`) permite `img-src blob:`: el cliente muestra las fotos y los adjuntos con una URL `blob:` creada a partir de la respuesta con la sesión. No se abre ninguna otra fuente.
- Un módulo nuevo que guarde archivos usa `fileStorage.service` y `upload.middleware`, arma la clave con `buildStorageKey` y escribe su fila después del archivo.
- Un despliegue crea `FILES_DIR` con permisos solo para el usuario del servidor y la incluye en el respaldo.
- Los tests usan una carpeta temporal (`FILES_DIR` en `test/helpers/setupEnv.js` y `test/isolation/setupEnv.js`).

## Dónde

`server/src/common/services/fileStorage.service.js`, `server/src/common/middlewares/upload.middleware.js`, `server/src/common/configs/env.config.js` (`ENV.filesDir`), `server/src/bootstrap/loadEnv.js`, `server/.env.template`, `server/src/modules/clinical/attachments/`, `server/src/cron/jobs/attachmentsCleanup.job.js`, `database/migrations/0041_attachments.sql`; tests en `server/test/common/services/fileStorage.service.test.js` y `server/test/modules/clinical/attachments/`.
