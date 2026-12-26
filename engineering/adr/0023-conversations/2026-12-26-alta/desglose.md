# Desglose: alta de la bandeja de WhatsApp (ADR-0023, fase 13)

Decisiones tomadas por quien planifica (2026-12-26). Quien implementa no las cambia; si una no alcanza, para y lo reporta.

Referencias que se copian: `clinical/reminders` (puerto de envío, simulado, credenciales cifradas, envío después del commit), `clinical/attachments` (archivos en `FILES_DIR`, descarga con `nosniff` y `sandbox`), `security/profiles` (forma de módulo). Reglas: [ENDPOINT_STANDARD](../../../standards/ENDPOINT_STANDARD.md), [DATABASE_STANDARD](../../../standards/DATABASE_STANDARD.md), [ADR-0015](../../0015-multiClinic.md) y [DEC-045](../../../decisiones/DEC-045-alcance-clinica-central.md), [DEC-016](../../../decisiones/DEC-016-idempotencia-por-clave.md), [`ASYNC_OPERATION`](../../../patterns/ASYNC_OPERATION.md), [DEC-040](../../../decisiones/) (móvil primero).

## Datos fijos

| Qué | Valor |
| --- | --- |
| Migraciones | `0043_whatsapp_conversations.sql` (tablas), `0044_seed_conversations_permissions.sql` (página y permisos) |
| Tablas y prefijos | `tbl_whatsapp_accounts` (`wac`), `tbl_conversations` (`cnv`), `tbl_conversation_messages` (`cms`) |
| Página | `pag_id` 330, padre 200 (Pacientes), `WhatsApp`, `/clinical/conversations`, ícono `WhatsApp` |
| Permisos | 330 `clinical.conversations.view` "Ver la bandeja de WhatsApp"; 331 `clinical.conversations.reply` "Contestar por WhatsApp"; 332 `clinical.conversations.manage` "Asignar, cerrar y ligar conversaciones"; 333 `clinical.conversations.settings` "Conectar el número de WhatsApp". Administrador: los cuatro. Veterinario y Auxiliar: 330, 331, 332 |
| Constante | `PERMISSIONS.clinical.conversations = { view: 330, reply: 331, manage: 332, settings: 333 }` |
| Auditoría | Entidades nuevas `CUENTA_WHATSAPP` y `CONVERSACION` |
| Variables de entorno | `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN`, generadas por `loadEnv.js` en desarrollo como los demás secretos |
| Ventana | 24 horas desde `cnv_last_inbound_at` |
| Archivos recibidos | JPEG, PNG, WebP, PDF, audio OGG, MP3, AAC, M4A; hasta 16 MB; reconocidos por el contenido |
| Refresco | Conversación abierta 10 s; listado 30 s; contador del menú 60 s; y al volver a la pestaña |

### Columnas

- `tbl_whatsapp_accounts`: `wac_id`, `cli_id` (`UNIQUE`), `wac_provider` (`CHECK IN ('SIMULATED')`), `wac_display_phone` varchar(16) E.164, `wac_phone_number_id` varchar(64) `UNIQUE`, `wac_waba_id` varchar(64) null, `wac_credentials_enc` varchar(4000) null (cifrado con `MESSAGING_SECRETS_KEY`), `wac_coexistence` tinyint(1) default 0, `wac_state` varchar(12) `CHECK IN ('ACTIVE','DISCONNECTED','SUSPENDED')`, `wac_connected_at`, autoría `wac_create_by/at`, `wac_update_by/at` como `tbl_reminder_settings`. El simulado usa `wac_phone_number_id = 'SIM-' + cli_id`.
- `tbl_conversations`: `cnv_id`, `cli_id`, `cnv_contact` varchar(16) E.164, `cnv_contact_name` varchar(150) null, `own_id` null, `pet_id` null, `use_id_assigned` null, `cnv_state` `CHECK IN ('OPEN','CLOSED')`, `cnv_last_inbound_at` null, `cnv_last_message_at` not null, `cnv_last_preview` varchar(200) null, `cnv_unread` int not null default 0 (`CHECK >= 0`), autoría. `UNIQUE (cli_id, cnv_contact)`, `UNIQUE (cli_id, cnv_id)` (para la FK de los mensajes), índice `(cli_id, cnv_state, cnv_last_message_at)`. FK compuestas `(cli_id, own_id)`, `(cli_id, pet_id)`; `use_id_assigned` a `tbl_users`.
- `tbl_conversation_messages`: `cms_id`, `cli_id`, `cnv_id` (FK `(cli_id, cnv_id)`), `cms_direction` `IN/OUT`, `cms_type` `TEXT/IMAGE/DOCUMENT/AUDIO/TEMPLATE/UNSUPPORTED`, `cms_text` text null, `cms_file_key`, `cms_file_mime`, `cms_file_name`, `cms_file_size` null, `cms_provider_id` varchar(128) null `UNIQUE`, `cms_state` `RECEIVED/PENDING/SENT/DELIVERED/READ/FAILED`, `cms_error` varchar(300) null, `use_id_author` null, `rem_id` null (FK `(cli_id, rem_id)` si existe el `UNIQUE` en `tbl_reminders`; si no, se agrega), `cms_idempotency_key` `UNIQUE` null, `cms_from_phone` tinyint(1) default 0 (eco de la app del celular), `cms_at` timestamp(3) (hora del mensaje en WhatsApp o de creación), `cms_create_at`, `cms_update_at`. `CHECK`: un `IN` no tiene `use_id_author` y su estado es `RECEIVED`; un `OUT` no es `RECEIVED`. Índice `(cli_id, cnv_id, cms_at)`.

Las tres tablas entran en `CLINIC_SCOPED_MODELS` en el mismo cambio; `npx prisma db pull` después de la migración.

### Mensajes de error (exactos)

| Caso | HTTP | Texto |
| --- | --- | --- |
| Conversación ajena o inexistente | 404 | No se encontró la conversación. |
| Mensaje ajeno o inexistente | 404 | No se encontró el mensaje. |
| Clínica sin número activo | 409 | La clínica no tiene WhatsApp conectado: conéctalo en Datos de la clínica. |
| Ventana cerrada al contestar | 409 | Pasaron más de 24 horas desde el último mensaje del propietario: usa la plantilla para retomar la conversación. |
| Plantilla sin propietario | 409 | Liga la conversación a un propietario para enviarle la plantilla. |
| Plantilla sin consentimiento | 409 | El propietario no autorizó WhatsApp en su consentimiento de datos. |
| Mascota de otro propietario | 400 | La mascota no es del propietario ligado. |
| Reintentar algo que no falló | 409 | Solo se reintenta un mensaje que no se envió. |
| Simular sin el simulado o en producción | 409 | Solo se pueden simular mensajes con el proveedor simulado. |
| Ya hay un número conectado | 409 | La clínica ya tiene un número de WhatsApp conectado. |

Plantilla "Retomar la conversación": `Hola {nombre}, te escribimos de {clínica} sobre tu mensaje. Responde este mensaje para seguir hablando.` (`{nombre}` = primer nombre del propietario).

## Fichas

### Bloque A — base de datos, cuenta y simulado

| # | Ficha | Archivos |
| --- | --- | --- |
| 13.1 | Migración 0043 con las tres tablas, `CLINIC_SCOPED_MODELS`, `db pull` | migración, `clinicScope.service.js`, `schema.prisma` |
| 13.2 | Migración 0044 (página 330, permisos 330–333 por perfil en todas las clínicas, como 0042), constante de permisos, entidades de auditoría | migración, `permissions.constants.js`, `audit.service.js` |
| 13.3 | Puerto `whatsappProviders.js` (`send(message, account)` → `{ status: "ACCEPTED", providerId }` o `{ status: "REJECTED", message }`, lanza si el servicio cae; `downloadMedia(mediaId, account)` → `{ buffer, mime }`) y `simulatedWhatsapp.js` (acepta con `SIM-<cms_id>`, rechaza o cae según `{ simulate }` de las credenciales como `simulatedChannel.js`); `conversationsTerms.js` (estados, ventana, plantilla, `waIdToE164`, vista previa de 200 caracteres) | 3 archivos + tests |
| 13.4 | Cuenta: `get_account`, `connect_account` (solo simulado: número visible E.164), `disconnect_account`; bitácora `CUENTA_WHATSAPP` | service, validation, controller/routes |

### Bloque B — recepción

| # | Ficha | Archivos |
| --- | --- | --- |
| 13.5 | `ingestWebhookPayload(payload)`: por cada `entry[].changes[].value` busca la cuenta por `metadata.phone_number_id` con `runWithoutClinicScope` (desconocida o no `ACTIVE`: evento de seguridad, se descarta) y sigue en `runInClinicScope`. Una transacción guarda los mensajes (`messages[]`), los ecos (`field = smb_message_echoes`, `value.message_echoes[]` → `OUT`, `cms_from_phone = 1`, estado `SENT`) y los estados (`statuses[]`, sin retroceder: `SENT < DELIVERED < READ`; `failed` → `FAILED` con el error). Crea la conversación si no existe, la reabre si estaba cerrada, liga al propietario si hay uno solo activo con ese celular (y a su mascota si tiene una sola), sube `cnv_unread` y `cnv_last_inbound_at`. Repetidos: el `UNIQUE` del id los ignora | service de recepción + tests |
| 13.6 | Descarga después del commit de imagen, documento y audio con `downloadMedia` y `fileStorage.service.js` (tipo por contenido; si falla o no es permitido, el mensaje queda con el texto "No se pudo descargar el archivo; míralo en el celular."); video, sticker, ubicación, contactos → `UNSUPPORTED` con "El propietario envió un <tipo>; míralo en el celular." | service + tests |
| 13.7 | Módulo `app/whatsappWebhook`: `GET` responde `hub.challenge` si `hub.mode=subscribe` y `hub.verify_token` coincide (si no, 403); `POST` con cuerpo crudo (`express.raw` montado en `app.js` antes de `express.json` solo para esa ruta), firma `X-Hub-Signature-256` con `crypto.timingSafeEqual` (inválida o ausente: 401), límite propio de 600 por minuto, responde 200 después de guardar. Se monta en `main.routes.js` antes de `/app` | 3 archivos + tests |

### Bloque C — bandeja

| # | Ficha | Archivos |
| --- | --- | --- |
| 13.8 | Listado `pagination_conversations` (pestañas `open`, `unread`, `unidentified`, `mine`, `closed`; búsqueda por nombre del contacto, nombre del propietario o número), `get_conversation` (conversación con propietario, mascota, asignado, `windowOpen`, `windowEndsAt` y los últimos 200 mensajes; pone `cnv_unread = 0`), `unread_count`, `find_conversation` (por `ownId` o `petId` → `cnvId` o null), `message_file` (descarga) | service, validation, controller/routes |
| 13.9 | Contestar: `send_message` (`Idempotency-Key`, texto 1–4.096, ventana abierta, cuenta activa; crea `PENDING`, commit, envía, guarda `SENT` con `cms_provider_id` o `FAILED` con el error), `retry_message`, `send_resume_template` (propietario ligado y consentimiento vigente con WhatsApp; tipo `TEMPLATE`, se permite con la ventana cerrada) | service + tests |
| 13.10 | Gestión: `link_conversation` (propietario y mascota de la clínica, mascota del propietario), `assign_conversation` (usuario activo de la clínica o null), `close_conversation`, `reopen_conversation`; bitácora `CONVERSACION`. `simulate_inbound` (permiso 331; solo con la cuenta simulada y `NODE_ENV !== 'production'`; `{ from, name, text }` pasa por el mismo `ingest` de 13.5 con un id `SIMIN-<uuid>`) | service + tests |
| 13.11 | Aislamiento: cada endpoint nuevo con la conversación, el mensaje o la mascota de la otra clínica responde 404; un mensaje que entra por el número de la clínica A no aparece en la B | `test/isolation/` |
| 13.12 | Cliente: `conversationsApi.js`; `ConversationsPage.jsx` en `views/clinical/conversations/` con lista y conversación (en el celular, pantallas separadas; `?cnvId=` abre una); burbujas con hora, estado (enviado, entregado, leído, fallido con "Reintentar"), autor del equipo y "desde el celular"; caja de respuesta con contador de 4.096; aviso de ventana cerrada con "Enviar plantilla"; encabezado con propietario y mascota (enlaces a sus fichas), "Ligar", "Asignar", "Cerrar"/"Reabrir"; "Simular mensaje del propietario" solo con la cuenta simulada | 3–4 componentes + tests |
| 13.13 | Ruta en `MainRoutes.jsx` (permiso 330), ícono `WhatsApp` en `menuIcons.js`, contador de no leídos en el menú; sección WhatsApp en `ClinicSettingsPage` (estado, conectar con el simulado, desconectar con confirmación; permiso 333); botón "Ver conversación de WhatsApp" en las fichas de propietario y mascota cuando `find_conversation` devuelve una | archivos del cliente + tests |

### Bloque D — recordatorios, recorrido y documentación

| # | Ficha | Archivos |
| --- | --- | --- |
| 13.14 | Recordatorios: si el aviso sale por WhatsApp y la clínica tiene cuenta `ACTIVE`, se envía por `whatsappProviders` con la cuenta y queda como mensaje `OUT` `TEMPLATE` con `rem_id` en la conversación del celular del propietario (se crea si no existe, ligada al propietario y la mascota del aviso). Sin cuenta activa, sigue el camino actual | `reminders.service.js`, service de conversaciones + tests |
| 13.15 | Recorrido e2e `14-conversations.spec.js`: conectar el número simulado; simular un mensaje de un propietario existente (queda ligado); contestarlo; ventana cerrada (dato preparado por la API o la BD de QA) con plantilla; mensaje de un número desconocido, ligarlo; cerrar y reabrir; la otra clínica no ve la conversación | e2e |
| 13.16 | Documentación: DOM-34 y DOM-35 en invariantes, DEC-043 (prefijos y rango 330–339), `ARCHITECTURE` (webhook, única escritura sin sesión), README y `STACK` (variables nuevas), `PROJECT_STATE`, `REUSE_CATALOG` si algo es compartido, reporte `01-implementacion.md` en esta carpeta, plan y ADR (fila de "Cambios") | docs |

Orden: A → B → C → D. Cada bloque termina con lint, tests del servidor y del cliente, aislamiento contra MySQL y build en verde.
