# ADR-0020: Adjuntos de la historia clínica y foto de la mascota

## Estado

`Aceptado` el 2026-12-25: Juan aprobó los valores de "Decisiones tomadas con Juan" tal cual ("Aprobar así", 2026-12-25), con la dependencia `multer` y los archivos en el disco del servidor (preguntas A y B). La pregunta C (cobrar o limitar el espacio por clínica) sigue abierta y no bloquea la fase. Implementado en la fase 12, bloque D, el 2026-12-25 (servidor, cliente y e2e).

## Fecha

2026-12-25

## Contexto

Juan pidió armar la fase 12 ("Arma la fase 12", 2026-12-25) sobre la propuesta de adjuntos, desparasitación, carnet de vacunas en PDF y sala de espera. En una clínica, la consulta casi siempre trae algo que no cabe en un campo de texto: la foto de una herida o una lesión de piel, el resultado del laboratorio en PDF, la radiografía o la ecografía impresas, la historia que el propietario trae de otra clínica. Hoy eso se queda en el celular del veterinario o en una carpeta de papel. La mascota tampoco tiene foto, y en recepción ayuda a no confundir dos "Lucas" de la misma raza.

**Fuera de este ADR:** imágenes DICOM y un visor de radiología, video, firma del propietario sobre un consentimiento, logo de la clínica (se puede montar después sobre el mismo almacenamiento), compartir un adjunto con el propietario por enlace, reconocimiento de texto (OCR) y borrado físico de archivos (pendiente legal, [plan](../../docs/plan-v1.md), decisión 10). La paginación de los listados sigue [DEC-013](../decisiones/DEC-013-paginacion.md); el aislamiento entre clínicas, [ADR-0015](0015-multiClinic.md) y [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md).

## Problema

1. Dónde se guardan los archivos y cómo se sirven sin que otra clínica, otro usuario o el navegador los expongan.
2. Cómo llegan del celular o del computador al servidor sin pasar por el límite de 1 MB del cuerpo JSON.
3. Qué pasa con un adjunto de un registro ya cerrado y firmado, y con uno subido por error.
4. Cuánto pesan y cuánto espacio va a ocupar cada clínica.

## Estado actual

**CONFIRMADO** en el código el 2026-12-25 (`main` en `f54163f`):

- No hay adjuntos ni almacenamiento de archivos en disco. El servidor no tiene `multer` ni otra librería de subida (`server/package.json`).
- El único archivo guardado es la **firma del veterinario**: PNG o JPEG de hasta 200 KB en `tbl_user_signatures.usg_image` (`mediumblob`), enviada en base64 dentro del JSON, con el tipo reconocido por la cabecera del archivo (`usersTerms.js`, `detectImageMime`). La carga desde Excel también viaja en base64 y no se guarda (`inventoryImport.service.js`, hasta 700 KB).
- `app.js` acepta cuerpos JSON de hasta **1 MB** (`express.json({ limit: "1mb" })`) y usa `helmet`.
- Un registro clínico tiene estados abierto, cerrado y anulado, con historial (`tbl_clinical_record_history`, acciones `CREATE`, `CLOSE`, `CORRECT`, `VOID`) ([ADR-0009](0009-clinicalRecords.md)).
- `tbl_pets` no tiene foto. `clinical.pets.edit` (212) lo tienen los tres perfiles.
- `server/src/cron/` corre tareas con `node-cron` (`billing-retry`, `reminders-dispatch`).
- No hay flujo de despliegue en el repositorio; el servidor de producción previsto es propio (un VPS).

## Decisión

1. **Módulo nuevo `clinical/attachments`** (prefijo `/api/clinical/attachments/`), en el área `clinical` que ya existe; rango de permisos **270–279**. No tiene página propia: los adjuntos se ven en el registro y en la ficha de la mascota.

2. **Tabla `tbl_attachments`** (prefijo `att`, con `cli_id`): mascota (obligatoria), registro clínico de esa mascota (opcional: un examen que trae el propietario va solo a la mascota), categoría, título corto opcional, fecha del examen o de la foto (opcional), nombre original del archivo (solo para mostrar), tipo, tamaño, huella SHA-256, ruta interna, estado y motivo de anulación. Categorías: `PHOTO` (foto clínica), `LAB` (laboratorio), `IMAGING` (radiografía, ecografía), `DOCUMENT` (historia externa, remisión, consentimiento firmado escaneado), `OTHER` y `PET_PHOTO` (la foto de perfil).

3. **Dónde se guardan: en el disco del servidor, fuera de la carpeta de la aplicación**, en la ruta de la variable `FILES_DIR`. Valor por defecto en desarrollo: `server/storage/` (fuera de git; el aprovisionador de desarrollo la agrega a `server/.env`, [DEC-037](../decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)). En producción, una ruta como `/var/lib/veterinaria/archivos`, que un despliegue no borra. El servidor escribe con este orden: `<FILES_DIR>/<cli_id>/<año>/<mes>/<att_id>`, **sin extensión y sin nada que venga del usuario**; la ruta se arma con ids que genera el servidor y se verifica que quede dentro de `FILES_DIR`. El acceso pasa por un puerto `common/services/fileStorage.service.js` (guardar, leer, borrar) con un adaptador de disco, para poder cambiar a un almacenamiento en la nube compatible con S3 sin tocar los módulos (pregunta A).

4. **Subida con `multer`** (dependencia nueva, pregunta B): `multipart/form-data`, un archivo por petición, en memoria, con el límite de tamaño cortado por `multer` antes de leer todo. El JSON global sigue en 1 MB.

5. **Tipos y tamaños:** JPEG, PNG, WebP y PDF, **reconocidos por el contenido** (cabecera del archivo), nunca por la extensión ni por lo que diga el navegador, como la firma. Hasta **10 MB** por archivo y **20 adjuntos activos por registro clínico**. **Las fotos se reducen en el navegador** antes de subir (lado mayor de 2.048 px, JPEG al 85 %): una foto de celular de 4 MB queda en unos 500 KB y el navegador quita los datos EXIF, que pueden llevar la ubicación GPS de la casa del propietario. El servidor no transforma imágenes (no agrega `sharp`).

6. **Orden de escritura, archivo y fila:**
   1. validar permiso, mascota y registro de la clínica de la sesión, tipo y tamaño;
   2. escribir el archivo con un nombre temporal y renombrarlo a su ruta final (un archivo a medias nunca queda con el nombre bueno);
   3. en una transacción: la fila, la línea del historial del registro y la bitácora;
   4. si la transacción falla, se borra el archivo.

   Una tarea diaria (`attachments-cleanup`, 3:00 a. m.) borra los archivos de más de 24 horas que no tienen fila, por si el proceso se cayó entre el paso 2 y el 3. Una fila sin archivo (por ejemplo, un respaldo restaurado a medias) se muestra como "Archivo no disponible" y queda en el log.

7. **Un registro cerrado sí recibe adjuntos.** El resultado del laboratorio llega días después de cerrar la consulta: adjuntarlo no cambia lo firmado, se suma. Cada adjunto que entra o se anula deja una línea en el historial del registro (acciones nuevas `ATTACH` y `DETACH`) con quién y cuándo. Un registro **anulado** no recibe adjuntos.

8. **Los adjuntos no se editan ni se borran: se anulan** con motivo (de 3 a 300 caracteres). El archivo se conserva y deja de mostrarse en la galería; el historial y la bitácora guardan quién lo anuló. El título y la categoría tampoco se editan: un error se corrige anulando y subiendo de nuevo. El borrado físico queda con el pendiente legal de supresión de datos.

9. **Foto de la mascota:** un adjunto de categoría `PET_PHOTO` y una columna `att_id_photo` en `tbl_pets` (FK compuesta con `cli_id`) que apunta a la vigente. Cambiar la foto anula la anterior en la misma transacción. Se reduce en el navegador a 800 px. Sale en la ficha, en los listados (avatar), en la sala de espera y en el carnet de vacunas.

10. **Cómo se sirven:** solo por el endpoint `get_attachment_file`, nunca como archivo estático. El servidor busca la fila con el alcance de clínica de Prisma (otra clínica recibe 404), revisa el permiso y envía el archivo con:
    - `Content-Type` guardado en la fila, `X-Content-Type-Options: nosniff` y `Cache-Control: private, no-store`;
    - `Content-Disposition` con el nombre limpio (`inline` para imágenes y PDF, `attachment` si se pide descargar);
    - `Content-Security-Policy: sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'`, para que un PDF o una imagen no ejecuten código en la sesión de la app.

    El cliente pide el archivo con su sesión (axios, cookies) y lo muestra con un `blob:`; las miniaturas de la galería son la misma imagen, cargada solo cuando se ve en pantalla.

11. **Espacio por clínica:** sin cupo en esta fase. La plataforma ve en el listado de clínicas cuánto ocupa cada una (suma de `att_size`, activos y anulados), para decidir con datos si cobra o limita el almacenamiento (pregunta C).

12. **Varias clínicas** ([ADR-0015](0015-multiClinic.md)): `cli_id NOT NULL`, en `CLINIC_SCOPED_MODELS` en la misma migración, índices que empiezan por `cli_id`, FK compuestas a mascota y registro; la carpeta de cada clínica es suya. La suite de aislamiento cubre subir, listar, descargar y anular con ids de otra clínica.

### Decisiones tomadas con Juan

| # | Pregunta | Valor por defecto | Decisión |
| --- | --- | --- | --- |
| 1 | Dónde se guardan los archivos | Disco del servidor en `FILES_DIR`, detrás de un puerto que admite la nube después | 3 |
| 2 | Cómo se suben | `multipart` con `multer`, un archivo por petición | 4 |
| 3 | Qué se acepta | JPEG, PNG, WebP y PDF, por contenido; 10 MB por archivo; 20 por registro | 5 |
| 4 | Fotos | Reducidas en el navegador a 2.048 px (800 px la de perfil), sin EXIF | 5, 9 |
| 5 | Registro cerrado | Recibe adjuntos, con línea en su historial; el anulado no | 7 |
| 6 | Error al subir | Se anula con motivo; nunca se edita ni se borra el archivo | 8 |
| 7 | Quién anula | Administrador y Veterinario | — |
| 8 | Cupo por clínica | Sin cupo; la plataforma ve el espacio usado | 11 |

### Decisiones que solo toma Juan

- **A. Disco del servidor o almacenamiento en la nube.** El disco no cuesta más pero obliga a respaldar la carpeta `FILES_DIR` junto con la base de datos, y crece con el disco del VPS. Un almacenamiento compatible con S3 (el del mismo proveedor del VPS, DigitalOcean Spaces, Amazon S3, Cloudflare R2) cobra por GB al mes y tiene sus propios respaldos. Recomiendo empezar en disco: el puerto permite cambiar sin tocar los módulos. No bloquea la fase.
- **B. Dependencia `multer`** (la librería estándar de Express para subir archivos, en su versión 2, que corrigió los avisos de seguridad de la 1). Sin ella, la alternativa es base64 en JSON con un límite propio para esa ruta, ver "Alternativas". Bloquea la ficha 12.19.
- **C. Cobrar o limitar el espacio por clínica** al vender la app. Es comercial; la fase solo lo mide. No bloquea la fase.

## Justificación

- El disco es lo más simple que cumple hoy, con un VPS propio; el puerto deja la puerta abierta a la nube sin rehacer nada.
- Guardar los archivos en la base de datos (como la firma) sirve para 200 KB, pero con fotos y PDF de varios MB la base crece rápido, los respaldos se vuelven lentos y cada lectura carga el archivo entero en memoria.
- Reconocer el tipo por el contenido, no servir nada como estático y mandar `sandbox` cierran las dos vías clásicas de ataque con archivos subidos: un HTML disfrazado de imagen y un PDF con código.
- Anular en lugar de borrar mantiene la historia clínica como evidencia, igual que los registros (ADR-0009).
- Reducir en el navegador ahorra espacio, datos móviles y la ubicación del propietario, sin una librería nativa en el servidor.

## Alternativas consideradas

### Archivos en la base de datos (`mediumblob`)

Un solo respaldo y transacción real entre fila y archivo. Pero `mediumblob` llega a 16 MB, la base crecería con cada foto, Prisma carga el archivo completo en memoria y los respaldos de MySQL se vuelven pesados. Sirve para la firma; no para la galería de una clínica.

### Base64 en JSON sin `multer`

Evita la dependencia. Obliga a abrir el límite del cuerpo JSON a unos 14 MB en esa ruta (el base64 pesa un 33 % más), el servidor tiene el archivo dos veces en memoria (texto y bytes) y el límite global de 1 MB tendría una excepción. Queda como plan B si Juan no aprueba `multer` (pregunta B), con el límite bajado a 5 MB por archivo.

### Almacenamiento en la nube desde el inicio

Escala solo y sus respaldos son del proveedor, pero suma una cuenta, credenciales y un costo mensual antes de tener clínicas usando la app. El puerto lo deja para cuando haga falta (pregunta A).

### Servir los archivos como estáticos con una URL difícil de adivinar

Más rápido y con caché del navegador, pero una URL que se comparte o queda en el historial del navegador abre el archivo sin sesión ni permiso. Descartado.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_pets ||--o{ tbl_attachments : "(cli_id, pet_id)"
  tbl_clinical_records |o--o{ tbl_attachments : "(cli_id, clr_id)"
  tbl_pets |o--o| tbl_attachments : "att_id_photo (foto vigente)"
```

```text
Navegador ──(reduce la foto)──► POST upload_attachment (multipart) ──► multer (10 MB, memoria)
   ► validar ► fileStorage.save (temporal → final) ► transacción (fila + historial + bitácora)
   └─ si falla ► fileStorage.delete
GET get_attachment_file ► fila con alcance de clínica ► permiso ► fileStorage.read ► respuesta con nosniff y sandbox
```

## Reglas de negocio

- Un adjunto pertenece a una mascota de la clínica; si nombra un registro, es un registro de esa misma mascota (DOM-30, nueva).
- Un registro anulado no recibe adjuntos; uno abierto o cerrado sí (DOM-31, nueva).
- Un adjunto anulado no vuelve a estar activo; su archivo se conserva.
- Una mascota tiene a lo sumo una foto vigente, y es un adjunto `PET_PHOTO` activo de esa mascota.

## Seguridad

- Tipo por contenido, nombre interno generado por el servidor, ruta verificada dentro de `FILES_DIR`, sin servir estáticos, `nosniff` y `sandbox` en cada descarga.
- `multer` corta por tamaño antes de terminar de leer, y el límite de peticiones de `/api` sigue aplicando.
- La pantalla advierte no subir documentos de identidad ni datos bancarios del propietario.
- Los archivos no se registran en el log; solo su id y su tamaño.

## Autorización

Rango 270–279.

| Permiso | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| `clinical.attachments.view` (270: ver y descargar) | Sí | Sí | Sí |
| `clinical.attachments.upload` (271: subir) | Sí | Sí | Sí |
| `clinical.attachments.void` (272: anular con motivo) | Sí | Sí | No |

Cambiar la foto de la mascota usa `clinical.pets.edit` (212), que ya tienen los tres perfiles.

## Auditoría

Bitácora de subir y anular (sin el contenido); línea en el historial del registro (`ATTACH`, `DETACH`) cuando el adjunto es de un registro; la huella SHA-256 permite comprobar después que el archivo no cambió.

## Validaciones

Categoría de la lista; título de hasta 120 caracteres; fecha del examen no futura; motivo de anulación de 3 a 300 caracteres; registro de la misma mascota y no anulado; máximo 20 activos por registro; tipo y tamaño como dice la decisión 5. Mensajes: "Solo se aceptan fotos (JPEG, PNG, WebP) o PDF.", "El archivo pesa más de 10 MB.", "Este registro ya tiene 20 adjuntos.", "No se puede adjuntar a un registro anulado."

## Integridad de datos

`CHECK` de categoría, de estado (`ACTIVE`, `VOIDED`) y de "anulado ⇔ motivo"; `CHECK` de tamaño mayor que cero y hasta 10 MB; FK compuestas `(cli_id, pet_id)` y `(cli_id, clr_id)`; `UNIQUE` de la ruta interna y de la clave de idempotencia; FK `(cli_id, att_id_photo)` desde `tbl_pets`. Que el registro sea de la misma mascota lo valida el service bajo el bloqueo del registro.

## Transacciones

Subir a un registro bloquea el `REGISTRO_CLINICO` (para contar los 20 y ver que no esté anulado); subir solo a la mascota y cambiar la foto bloquean la `MASCOTA`. Anular es una actualización condicionada a `ACTIVE`, sin bloqueo. El archivo se escribe antes de la transacción (decisión 6). Sin entidades nuevas en `LOCK_ORDER`.

## Concurrencia

Dos subidas al mismo registro se serializan por su bloqueo, así que el tope de 20 se respeta. Dos cambios de foto de la misma mascota se serializan por la `MASCOTA`: queda una sola vigente. Reintentar una subida con la misma clave de idempotencia devuelve el mismo adjunto y borra el archivo duplicado.

## Fuente de verdad

La fila manda: un archivo sin fila no existe para la app (y se limpia); una fila sin archivo se muestra como no disponible.

## Inmutabilidad

El archivo y sus datos no cambian después de subirse; solo pasan de activo a anulado.

## Consecuencias

### Positivas

- La historia clínica queda completa en un solo lugar, con la foto y el examen junto a la consulta.
- Recepción reconoce a la mascota por su foto.

### Negativas

- Hay que respaldar una carpeta además de la base de datos.
- Una dependencia más en el servidor.

## Riesgos

- **Respaldo incompleto:** si se respalda solo la base de datos, los archivos se pierden con el disco. Se mitiga documentando el respaldo de `FILES_DIR` en el README de despliegue y con el aviso de "Archivo no disponible".
- **Disco lleno:** se mitiga con la reducción de fotos y con el espacio por clínica a la vista de la plataforma.

## Impacto técnico

### Frontend

Sección "Adjuntos" en el detalle de consulta, vacunación y desparasitación (subir desde el computador o la cámara del celular, galería, visor, anular); pestaña "Archivos" en la ficha de la mascota con filtro por categoría; foto de la mascota en la ficha, los listados y la sala de espera; espacio usado en el listado de clínicas de la plataforma. Componentes compartidos nuevos en [`REUSE_CATALOG`](../REUSE_CATALOG.md): `FileDropzone`, `AttachmentGallery`, `useAuthorizedFile` y `resizeImage`.

### Backend

Módulo `clinical/attachments`; `common/services/fileStorage.service.js` con el adaptador de disco; `common/middlewares/upload.middleware.js` con `multer`; tarea `attachments-cleanup`; `save_pet_photo` en `clinical/pets`.

### Base de datos

`tbl_attachments`; `att_id_photo` en `tbl_pets`; acciones `ATTACH` y `DETACH` en el `CHECK` de `tbl_clinical_record_history`; permisos 270–272.

### Infraestructura

Variable `FILES_DIR` en `.env.template` y en el aprovisionador; la carpeta y su respaldo en el servidor de producción. Ficha DEC nueva con la regla del almacenamiento (DEC-049).

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Archivos clínicos | No existen | Adjuntos por mascota y por registro, anulables | Todo |
| Foto de la mascota | No existe | Una foto vigente | Todo |
| Almacenamiento | Solo la firma en BD | Disco detrás de un puerto | Puerto, adaptador y limpieza |

## Brechas identificadas

DICOM; adjuntar desde el correo; compartir con el propietario; logo de la clínica en los PDF; almacenamiento en la nube (pregunta A); borrado físico (legal).

## Plan de implementación

Fase 12, bloque D, en [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-25 | Alta: adjuntos, foto de la mascota, limpieza y espacio por clínica (fase 12, bloque D) | [`2026-12-25-alta/`](0020-attachments/2026-12-25-alta/01-implementacion.md) | Terminado |

## ADR relacionados

[ADR-0009](0009-clinicalRecords.md) (historial del registro), [ADR-0008](0008-pets.md) (mascota), [ADR-0005](0005-clinicSettings.md) (firma, el primer archivo), [ADR-0015](0015-multiClinic.md), [ADR-0021](0021-dewormings.md), propuesta del [carnet en PDF](0011-vaccinations/2026-12-25-carnet-pdf/propuesta.md) (usa la foto).

## Referencias

[ADR-0004](0004-integridad-transaccional.md) (bloqueos e idempotencia); [`anti-patterns/SECURITY.md`](../anti-patterns/SECURITY.md); OWASP, "File Upload Cheat Sheet".
