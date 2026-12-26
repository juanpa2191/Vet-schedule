# ADR-0023: Bandeja de WhatsApp de la clínica (leer y contestar desde la app)

## Estado

`Aceptado` el 2026-12-26: Juan aprobó los valores de "Decisiones con valor por defecto" tal cual ("Aprobar así", 2026-12-26). Siguen abiertas las preguntas de "Decisiones que solo toma Juan". Como [ADR-0017](0017-billing.md) y [ADR-0018](0018-reminders.md), la fase 13 se construye y se prueba con un **proveedor simulado**; la conexión real con WhatsApp espera esas respuestas y el trámite con Meta.

Implementado el 2026-12-26 en la fase 13 con el proveedor simulado (ver "Cambios" y "Desvíos de la implementación").

## Fecha

2026-12-25

## Contexto

Juan pidió poder contestar los mensajes de WhatsApp desde la aplicación (2026-12-25). Hoy cada clínica atiende WhatsApp en un celular aparte: lo que el propietario pregunta no queda ligado a su ficha ni a la mascota, solo lo ve quien tiene el teléfono y se pierde cuando alguien cambia de turno.

[ADR-0018](0018-reminders.md) dejó los recordatorios con un canal simulado y tres preguntas abiertas (canal, proveedor y quién paga). Decidió también que las respuestas del propietario a un recordatorio "no se leen". Esta bandeja responde esas preguntas para WhatsApp y cambia esa última decisión: lo que el propietario conteste a un recordatorio llega a la bandeja.

**Fuera de este ADR:** confirmar o cancelar la cita con botones en el mensaje, un bot o respuestas automáticas con IA, campañas y mensajes promocionales, enviar fotos o documentos desde la app (en esta fase solo texto), llamadas de WhatsApp, grupos, Instagram y Messenger, y SMS. Un mensaje recibido no es parte de la historia clínica ([ADR-0009](0009-clinicalRecords.md)): quien atiende copia a la consulta lo que corresponda.

## Problema

1. Qué exige WhatsApp para que una app propia reciba y conteste mensajes, y quién hace cada trámite.
2. Cómo encaja con varias clínicas ([ADR-0015](0015-multiClinic.md)): cada una con su número, sin que una vea los mensajes de otra.
3. Cómo se liga una conversación al propietario y a la mascota.
4. Quién puede leer y contestar, y qué se puede contestar fuera de la ventana de 24 horas.
5. Cómo se construye y se prueba antes de conectar el WhatsApp real.

## Estado actual

**CONFIRMADO** en el código el 2026-12-25 (`main` en `e082902`):

- No se recibe ni se envía ningún mensaje real. `clinical/reminders` tiene el puerto `channels.js` con un solo adaptador, `simulatedChannel.js`, que guarda el texto en `tbl_reminders` y responde aceptado, rechazado o caído según las credenciales de prueba.
- `tbl_reminder_settings` guarda por clínica los canales, el proveedor (`rst_provider`) y sus credenciales cifradas con `MESSAGING_SECRETS_KEY` (`common/utils/secrets.utils.js`).
- `tbl_owners.own_mobile` es obligatorio y queda en formato E.164 (`+573001234567`; `normalizeMobile` en `phone.utils.js`), con índice `(cli_id, own_mobile)`. No es único: dos propietarios pueden compartir celular.
- `tbl_data_consents` guarda los canales autorizados por el propietario, entre ellos `dco_channel_whatsapp` ([ADR-0007](0007-owners.md)).
- No hay ningún endpoint que reciba llamadas de un servicio externo sin sesión: toda ruta de negocio pasa por `requirePermission`. `app/health` es la única ruta pública. El límite general de `/api` es 1000 peticiones por ventana (`rateLimit.middleware.js`).
- No hay tiempo real (Socket.IO no está implementado, [ARCHITECTURE](../ARCHITECTURE.md)); la sala de espera refresca cada 30 segundos ([ADR-0022](0022-waitingRoom.md)).
- `fileStorage.service.js` guarda archivos en `FILES_DIR` ([DEC-049](../decisiones/DEC-049-almacenamiento-archivos.md)).
- El repositorio no tiene despliegue: la app no está publicada en una dirección HTTPS fija.

**Qué exige WhatsApp** (INFERIDO de la documentación pública de Meta y de proveedores, revisada el 2026-12-25; lo confirma el proveedor que se elija):

- **Solo la API sirve.** La app de WhatsApp Business del celular no tiene API. Para leer y contestar desde un sistema propio se usa la *WhatsApp Business Platform* (Cloud API de Meta), directa o por un intermediario (BSP) como Twilio o 360dialog.
- **Una cuenta y un número por empresa.** Cada clínica es un negocio distinto ante Meta: su propia cuenta de WhatsApp Business (WABA), su número, su nombre visible y su forma de pago. La verificación del negocio con Meta sube los límites de envío.
- **Software para varias empresas.** Quien construye la app y conecta a sus clientes se registra como **Tech Provider**: una app de Meta en modo *Live*, verificación de su empresa, revisión de la app con acceso avanzado a `whatsapp_business_messaging` y `whatsapp_business_management`, y el **registro embebido** (*Embedded Signup*, versión 4; la 2 y la 3 quedaron obsoletas el 15 de octubre de 2026), una ventana de Meta donde cada clínica conecta su número sin entregar claves. Con Tech Provider, **Meta le cobra a cada clínica** con la tarjeta que ella registra; con un BSP, el BSP cobra (suele dar crédito y sumar su recargo).
- **Coexistencia.** Con Tech Provider la clínica puede **seguir usando la app de WhatsApp Business en su celular con el mismo número** y además la API: lo que conteste desde el celular le llega a la app como copia (`smb_message_echoes`) y se trae el historial de los últimos 180 días. Límites: sin grupos, sin mensajes temporales ni de una sola vista, 20 mensajes por segundo. Falta confirmar que esté disponible para números de Colombia.
- **Ventana de 24 horas.** Desde el último mensaje del propietario, la clínica puede contestar con texto libre durante 24 horas. Fuera de esa ventana solo puede escribir con una **plantilla aprobada por Meta**, por categorías: utilidad (recordatorios, avisos de la atención), marketing (promociones) y autenticación. Las plantillas son de cada WABA: cada clínica necesita las suyas aprobadas (el Tech Provider puede crearlas por la API al conectar la clínica).
- **Webhook.** Meta avisa cada mensaje recibido y cada cambio de estado (enviado, entregado, leído, fallido) con una petición HTTPS a una dirección pública, firmada con el secreto de la app (`X-Hub-Signature-256`). Reintenta si no recibe 200. Los adjuntos llegan como un id que se descarga con el token antes de que el enlace venza.
- **Costos en Colombia** (aproximados, en dólares, por mensaje entregado; tarifa vigente desde el 1 de octubre de 2026 según calculadoras de terceros revisadas el 18 de diciembre; **Meta anunció un alza para Colombia el 1 de enero de 2027** en utilidad, autenticación y servicio):

  | Mensaje | Meta | Con Twilio |
  | --- | --- | --- |
  | Recibido del propietario | Gratis | + US$0,005 |
  | Respuesta dentro de las 24 horas (servicio) | Gratis los primeros 1.000 al mes por número; después ~US$0,0008 (se cobra desde el 1 de octubre de 2026) | + US$0,005 |
  | Plantilla de utilidad (recordatorio, retomar la conversación) | ~US$0,0008 (dentro o fuera de la ventana desde el 1 de octubre de 2026) | + US$0,005 |
  | Plantilla de marketing | ~US$0,0125 | + US$0,005 |

  Ejemplo: una clínica con 600 respuestas y 500 recordatorios al mes paga a Meta unos US$0,40; por Twilio, sumando los 600 mensajes recibidos, unos US$9 más. Una cuenta sin forma de pago deja de entregar mensajes de servicio.

## Decisión

1. **Módulo nuevo `clinical/conversations`** (prefijo `/api/clinical/conversations/`, pantalla en `client/src/views/clinical/conversations/`), en el área `clinical` ([DEC-042](../decisiones/DEC-042-area-clinical.md)). Rango de permisos y página 330–339 ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md), libre). En el menú: **WhatsApp**, en el grupo Pacientes junto a la Agenda y la Sala de espera.

2. **Un número de WhatsApp por clínica, el mismo para la bandeja y para los recordatorios.** Tabla `tbl_whatsapp_accounts` (prefijo `wac`, una fila por clínica): proveedor, número visible (E.164), id del número y de la WABA en el proveedor (`wac_phone_number_id` único en toda la base), credenciales **cifradas** con `MESSAGING_SECRETS_KEY`, si usa coexistencia, estado (`DISCONNECTED`, `ACTIVE`, `SUSPENDED`) y fecha de conexión. El adaptador de WhatsApp de los recordatorios ([ADR-0018](0018-reminders.md), decisión 9) lee esta cuenta en lugar de credenciales propias, y cada recordatorio enviado por WhatsApp aparece también como mensaje saliente en la conversación del propietario.

3. **Conversaciones por clínica y por contacto.** `tbl_conversations` (prefijo `cnv`): clínica, número del contacto en E.164 (`UNIQUE (cli_id, cnv_contact)`), nombre que muestra WhatsApp, propietario y mascota (opcionales), estado (`OPEN`, `CLOSED`), usuario asignado (opcional), último mensaje recibido (para la ventana), último mensaje y no leídos. `tbl_conversation_messages` (prefijo `cms`): conversación, dirección (`IN`, `OUT`), tipo (`TEXT`, `IMAGE`, `DOCUMENT`, `AUDIO`, `TEMPLATE`, `UNSUPPORTED`), texto, archivo, id del mensaje en WhatsApp (`UNIQUE`), estado (`RECEIVED`; `PENDING` → `SENT` → `DELIVERED` → `READ` | `FAILED`), error, quién lo escribió, aviso de origen (`rem_id`) y fechas.

4. **Ligar al propietario.** Al llegar el primer mensaje de un número, si en la clínica hay **un solo** propietario activo con ese celular, la conversación queda ligada a él. Si hay varios o ninguno, queda "Sin identificar" y quien tiene permiso la liga a un propietario existente o crea uno desde la bandeja (con la autorización de datos de [ADR-0007](0007-owners.md)). La mascota se elige en la conversación entre las del propietario; si tiene una sola, queda elegida. Desde la ficha del propietario y de la mascota hay un enlace "Ver conversación de WhatsApp".

5. **Recibir por un webhook público con firma.** Módulo `app/whatsappWebhook` (prefijo `/api/app/whatsappWebhook`, área `app` existente), la **única ruta de escritura sin sesión** de la app:
   - `GET` responde la verificación de Meta con `WHATSAPP_VERIFY_TOKEN`.
   - `POST` lee el cuerpo crudo y verifica `X-Hub-Signature-256` con `WHATSAPP_APP_SECRET` (comparación de tiempo constante) **antes** de interpretarlo; una firma inválida responde 401 sin escribir nada. Límite de peticiones propio.
   - Busca la clínica por `wac_phone_number_id` (única lectura entre clínicas, con `runWithoutClinicScope`) y trabaja el resto dentro de `runInClinicScope`. Un número desconocido o una cuenta suspendida se descarta con 200, para que Meta no reintente, y deja un evento de seguridad.
   - En una transacción guarda los mensajes nuevos (el `UNIQUE` del id de WhatsApp hace inofensivo un reintento de Meta) y los cambios de estado de los salientes; responde 200 después del commit.
   - Descarga después del commit las fotos (JPEG, PNG, WebP), los PDF y las notas de voz (OGG, MP3, AAC, M4A) de hasta 16 MB a `FILES_DIR` con `fileStorage.service.js`, reconocidos por el contenido. Video, stickers, ubicación y contactos quedan como `UNSUPPORTED` con un texto ("El propietario envió un video; míralo en el celular").
   - El contenido de un mensaje es dato del propietario: nunca se interpreta como una orden para la app.

6. **Contestar desde la bandeja, después del commit.** Responder crea el mensaje `PENDING` en una transacción con `Idempotency-Key` ([DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)), y después del commit, en la misma petición, lo envía al proveedor y guarda el resultado ([`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md)); si falla, queda `FAILED` con el error y un botón "Reintentar". En esta fase solo se envía texto, de hasta 4.096 caracteres.

7. **La ventana de 24 horas la calcula el servidor** desde el último mensaje recibido. Con la ventana abierta, texto libre. Cerrada, la caja de respuesta se bloquea con el aviso "Pasaron más de 24 horas desde el último mensaje" y ofrece **una plantilla de utilidad** fija, "Retomar la conversación" ("Hola {nombre}, te escribimos de {clínica} sobre tu mensaje. Responde este mensaje para seguir hablando."), que solo sale si el propietario está ligado y autorizó WhatsApp en su consentimiento vigente (Ley 1581, como DOM-27). Las plantillas de los recordatorios y esta se crean en la WABA de cada clínica al conectarla.

8. **Conectar el número de la clínica.** En Datos de la clínica, sección WhatsApp, el Administrador conecta el número: con el proveedor real, abre el registro embebido de Meta y la app guarda lo que Meta devuelve; con el simulado, se activa en un clic. Desconectar deja de recibir y de enviar, conserva las conversaciones y apaga el canal WhatsApp de los recordatorios. La plataforma ve en su listado de clínicas si cada una tiene WhatsApp conectado, nunca los mensajes.

9. **Bandeja:** listado de conversaciones con filtros (abiertas, sin leer, sin identificar, asignadas a mí, cerradas) y búsqueda por nombre o número; en el celular, la lista y la conversación en pantallas separadas. La conversación muestra los mensajes con su hora y su estado (enviado, entregado, leído, fallido), quién del equipo contestó, el propietario y la mascota ligados con enlace a sus fichas, y acciones para asignar, cerrar y reabrir. Un mensaje nuevo en una conversación cerrada la reabre. Se actualiza cada 10 segundos con la conversación abierta, cada 30 segundos el listado y al volver a la pestaña; el menú muestra cuántas conversaciones tienen mensajes sin leer.

10. **Proveedor simulado** (`simulatedWhatsapp.js`, detrás del puerto, como el de los recordatorios): acepta los envíos con un id de prueba, marca los estados como entregado y leído, y responde rechazado o caído según las credenciales de prueba. En desarrollo y en el recorrido e2e, un botón "Simular mensaje del propietario" (solo con el simulado y fuera de producción) crea un mensaje entrante como si viniera del webhook. **Toda la fase se construye y se prueba con el simulado**; el adaptador real se escribe cuando Juan elija el proveedor y termine el trámite con Meta.

11. **Sin dependencias nuevas.** La API de Meta y la de los intermediarios se llaman con `fetch` de Node; la firma se verifica con `crypto` de Node.

12. **Varias clínicas** ([ADR-0015](0015-multiClinic.md), decisión 8): las tres tablas llevan `cli_id NOT NULL`, entran en `CLINIC_SCOPED_MODELS` en la misma migración, sus índices empiezan por `cli_id` y sus FK a propietario, mascota, usuario y aviso son compuestas con `cli_id`. La suite de aislamiento cubre los endpoints nuevos y un webhook con el número de una clínica que intenta escribir en otra.

### Decisiones con valor por defecto

Propuestas el 2026-12-25 y aprobadas por Juan tal cual el 2026-12-26.

| # | Pregunta | Valor por defecto | Decisión |
| --- | --- | --- | --- |
| 1 | Número | Uno por clínica, el mismo para bandeja y recordatorios | 2 |
| 2 | Ligar al propietario | Automático si un solo propietario tiene ese celular; si no, a mano | 4 |
| 3 | Qué se recibe | Texto, fotos, PDF y notas de voz; lo demás como aviso | 5 |
| 4 | Qué se envía | Solo texto, y la plantilla "Retomar la conversación" fuera de las 24 horas | 6, 7 |
| 5 | Quién contesta | Administrador, Veterinario y Auxiliar (ver "Autorización") | — |
| 6 | Asignar y cerrar | Opcional; cualquiera con permiso contesta cualquier conversación | 9 |
| 7 | Refresco | 10 segundos la conversación abierta, 30 el listado | 9 |
| 8 | Respuestas a recordatorios | Llegan a la bandeja (cambia la decisión 8 de ADR-0018); confirmar con un botón queda para después | — |
| 9 | Construcción | Con el proveedor simulado, como la DIAN y los recordatorios | 10 |

### Decisiones que solo toma Juan

No bloquean construir la fase con el simulado; bloquean conectar el WhatsApp real. Esta sesión no abre cuentas en Meta ni en un proveedor, no hace la verificación del negocio ni contrata servicios.

| # | Pregunta | Opciones | Recomendación |
| --- | --- | --- | --- |
| A | **Proveedor** | (1) Cloud API de Meta directa, con tu empresa registrada como Tech Provider. (2) Un intermediario: Twilio (US$0,005 por mensaje enviado o recibido, más Meta), 360dialog u otro | (1): sin recargo por mensaje y con coexistencia; a cambio, el trámite de Tech Provider con Meta lo haces tú |
| B | **Quién paga a Meta** | (1) Cada clínica, con su tarjeta en su cuenta de WhatsApp (Meta le cobra directo). (2) Tú pagas al intermediario y lo cobras en tu precio | (1): el costo es de centavos y no pasa por tus cuentas |
| C | **Qué número usa cada clínica** | (1) El que ya usa en la app de WhatsApp Business, con coexistencia (sigue contestando también desde el celular). (2) Un número nuevo solo para la app | (1) donde Meta lo permita para Colombia; si no, (2) |
| D | **Despliegue** | La app necesita estar publicada en una dirección HTTPS fija para que Meta entregue los mensajes | Resolverlo antes de conectar el número real |

## Justificación

- Un número por clínica es como funciona WhatsApp: cada negocio tiene su nombre visible, su cuenta y su pago; un número compartido mezclaría clínicas ante el propietario.
- Guardar el mensaje en la BD con un `UNIQUE` y enviar después del commit sigue los patrones ya probados de la factura electrónica y los recordatorios: la app no depende de que Meta responda en el momento.
- Ligar por el celular E.164 que ya existe evita que la recepción tenga que buscar al propietario en cada mensaje.
- Usar el mismo puerto y la misma llave de cifrado que los recordatorios evita una segunda configuración de WhatsApp.

## Alternativas consideradas

### Leer el WhatsApp del celular (WhatsApp Web o librerías no oficiales)

Gratis y sin trámite, pero va contra los términos de WhatsApp, Meta bloquea esos números y deja de funcionar sin aviso. No sirve para un producto que se vende.

### Un número de la plataforma para todas las clínicas

Un solo trámite, pero el propietario vería el nombre de la plataforma y no el de su clínica, y una conversación no sabría a qué clínica pertenece cuando el propietario va a dos.

### Una herramienta de bandeja ya hecha (Callbell, Wati, Respond.io) enlazada desde la app

Rápida de arrancar, pero los mensajes quedarían fuera de la ficha del propietario y cada clínica pagaría una suscripción aparte.

### Tiempo real con Socket.IO

Mensajes al instante, pero suma infraestructura que la app aún no tiene; un refresco de 10 segundos basta para atender WhatsApp.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_whatsapp_accounts |o--|| tbl_clinics : "cli_id"
  tbl_conversations }o--|| tbl_clinics : "cli_id"
  tbl_conversations }o--o| tbl_owners : "own_id"
  tbl_conversations }o--o| tbl_pets : "pet_id"
  tbl_conversations }o--o| tbl_users : "use_id_assigned"
  tbl_conversation_messages }o--|| tbl_conversations : "cnv_id"
  tbl_conversation_messages }o--o| tbl_reminders : "rem_id"
  tbl_conversation_messages }o--o| tbl_users : "use_id (quien escribió)"
```

```mermaid
sequenceDiagram
  participant P as Propietario (WhatsApp)
  participant Meta as Meta / proveedor
  participant W as /api/app/whatsappWebhook
  participant BD
  participant UI as Bandeja (recepción)
  P->>Meta: mensaje
  Meta->>W: POST firmado
  W->>W: verificar firma
  W->>BD: clínica por phone_number_id; guardar mensaje (UNIQUE)
  W-->>Meta: 200
  UI->>BD: refresco cada 10 s
  UI->>BD: responder: mensaje PENDING (Idempotency-Key)
  BD-->>UI: commit
  UI->>Meta: enviar (después del commit)
  Meta-->>BD: SENT; luego DELIVERED / READ por el webhook
```

## Reglas de negocio

- Texto libre solo con la ventana de 24 horas abierta; fuera de ella, solo la plantilla, y solo con el WhatsApp autorizado en el consentimiento vigente (DOM-34, nueva).
- Un mensaje de WhatsApp se guarda una sola vez (DOM-35, nueva, con `UNIQUE` del id de WhatsApp).
- Una clínica sin número conectado no recibe ni envía.
- Un mensaje no se edita ni se borra.

## Seguridad

- El webhook es la única escritura sin sesión: firma verificada antes de leer el cuerpo, límite de peticiones propio, sin datos en los registros más allá del id del mensaje. `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` son de la plataforma y van en `server/.env`; el aprovisionador de desarrollo genera valores de prueba ([DEC-037](../decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)).
- Los tokens de cada clínica se cifran con `MESSAGING_SECRETS_KEY` y nunca vuelven a la pantalla.
- El destino de una respuesta es el número de la conversación; un número escrito en la petición nunca es destino.
- Los archivos recibidos se guardan reconocidos por el contenido, se sirven solo con la sesión, con `nosniff` y `sandbox`, como los adjuntos ([ADR-0020](0020-attachments.md)).
- Los mensajes pueden traer datos de salud de la mascota y datos personales: se ven solo con `clinical.conversations.view` y dentro de la clínica.

## Autorización

Rango 330–339, página 330 "WhatsApp" en el grupo Pacientes.

| Permiso | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| `clinical.conversations.view` (ver la bandeja y los mensajes) | Sí | Sí | Sí |
| `clinical.conversations.reply` (contestar y enviar la plantilla) | Sí | Sí | Sí |
| `clinical.conversations.manage` (asignar, cerrar, reabrir, ligar propietario y mascota) | Sí | Sí | Sí |
| `clinical.conversations.settings` (conectar y desconectar el número) | Sí | No | No |

## Auditoría

Bitácora en conectar y desconectar el número (las credenciales como "cambiadas", sin valor), ligar o cambiar el propietario o la mascota, asignar, cerrar y reabrir. Los mensajes no van a la bitácora: cada uno ya guarda quién lo escribió, cuándo y su estado; los recibidos tienen autor de sistema.

## Validaciones

Respuesta de 1 a 4.096 caracteres; propietario y mascota de la misma clínica, y la mascota del propietario ligado; número de la cuenta en E.164; un solo número por clínica.

## Integridad de datos

`UNIQUE (cli_id)` en `tbl_whatsapp_accounts` y `UNIQUE (wac_phone_number_id)`; `UNIQUE (cli_id, cnv_contact)`; `UNIQUE (cms_provider_id)`; `CHECK` de dirección, tipo y estado, y de que un mensaje `IN` no tiene autor del equipo; FK compuestas con `cli_id`.

## Transacciones

Webhook: una transacción por entrega de Meta (mensajes y estados), sin bloqueo de entidades. Responder: crear el mensaje en una transacción; enviar y guardar el resultado después, con una actualización condicionada a que siga `PENDING`. Ligar, asignar y cerrar: actualizaciones simples de la conversación.

## Concurrencia

Dos entregas iguales de Meta: el `UNIQUE` del id deja entrar una. Dos personas que contestan a la vez: los dos mensajes salen, en el orden en que se guardaron. Dos clics en "Enviar": la `Idempotency-Key` deja uno. Un estado que llega antes que la respuesta del envío: se guarda el más avanzado.

## Fuente de verdad

WhatsApp dice qué se entregó y qué se leyó; la tabla de mensajes guarda lo que pasó por la app; el consentimiento dice si se puede escribir primero.

## Inmutabilidad

Los mensajes no se editan ni se borran; solo cambia el estado de un saliente.

## Consecuencias

### Positivas

- La conversación queda en la ficha del propietario, la ve todo el turno y no depende de un celular.
- Los recordatorios y la bandeja usan el mismo número, y el propietario puede contestar el recordatorio.
- El costo por mensaje en Colombia es de centavos.

### Negativas

- El trámite con Meta (empresa verificada, app revisada, Tech Provider) es largo y lo hace Juan.
- Fuera de las 24 horas solo se escribe con plantilla.
- Sin tiempo real: un mensaje puede tardar hasta 10 segundos en aparecer.
- Meta cambia sus reglas y precios con frecuencia (cobró los mensajes de servicio desde el 1 de octubre de 2026 y sube Colombia el 1 de enero de 2027).

## Riesgos

- Meta clasifica la plantilla "Retomar la conversación" como marketing: costaría ~US$0,0125 y podría rechazarse; se ajusta el texto.
- La coexistencia no esté disponible para Colombia: la clínica usaría un número nuevo (pregunta C).
- La clínica no registra forma de pago en Meta: sus mensajes dejan de entregarse; la sección WhatsApp muestra el estado de la cuenta.
- Un propietario con un celular compartido queda ligado al equivocado: el ligado automático solo ocurre con una coincidencia única y se puede cambiar.

## Impacto técnico

### Frontend

Pantalla WhatsApp (listado y conversación), sección WhatsApp en Datos de la clínica, enlaces desde las fichas de propietario y mascota, contador en el menú.

### Backend

Módulos `clinical/conversations` (servicio, puerto, simulado) y `app/whatsappWebhook` (firma, cuerpo crudo, límite propio); el adaptador de WhatsApp de los recordatorios lee `tbl_whatsapp_accounts` y escribe el mensaje saliente en la conversación.

### Base de datos

Migraciones de `tbl_whatsapp_accounts`, `tbl_conversations` y `tbl_conversation_messages`, y la semilla de la página 330 y los permisos 330–333; `CLINIC_SCOPED_MODELS`.

### API

`GET /api/clinical/conversations` (listado), `GET /:id` (mensajes), `POST /:id/messages` (responder), `POST /:id/template` (retomar), `PATCH /:id` (ligar, asignar, cerrar, reabrir), `GET` y `POST /api/clinical/conversations/account` (conectar, desconectar); `GET` y `POST /api/app/whatsappWebhook`.

### Tests

Unitarios de la firma, la ventana de 24 horas, el ligado al propietario, el webhook repetido y el envío con fallas; aislamiento entre clínicas; recorrido e2e con el simulado (mensaje entrante, respuesta, ventana cerrada con plantilla, ligar propietario, otra clínica sin acceso).

## Plan de construcción (fase 13, estimado)

Unas 20 fichas en cuatro bloques: (A) tablas, permisos y cuenta de WhatsApp con el simulado; (B) webhook con firma y recepción; (C) bandeja, respuesta y ventana; (D) recordatorios por la misma cuenta, enlaces en las fichas, aislamiento, e2e y documentación. El adaptador real de Meta es una ficha aparte que espera las preguntas A a D.

## Cambios

| Fecha | Cambio | Carpeta |
| --- | --- | --- |
| 2026-12-25 | Propuesto | — |
| 2026-12-26 | Aceptado; fase 13 (alta del módulo con el proveedor simulado) | [`0023-conversations/2026-12-26-alta/`](0023-conversations/2026-12-26-alta/desglose.md) |
| 2026-12-26 | Implementado con el proveedor simulado: servidor, pantalla, recordatorios por la cuenta de la clínica, recorrido e2e y documentación (fichas 13.1 a 13.16) | [`0023-conversations/2026-12-26-alta/01-implementacion.md`](0023-conversations/2026-12-26-alta/01-implementacion.md) |

### Desvíos de la implementación (2026-12-26)

Respecto del desglose y de este ADR; ninguno cambia una regla de negocio:

- `tbl_conversation_messages` tiene además `cms_idempotency_hash` (la huella del cuerpo que pide `runIdempotent`, [DEC-016](../decisiones/DEC-016-idempotencia-por-clave.md)) y `UNIQUE (cms_file_key)` (como `uq_attachments_storage_key`: un archivo, un mensaje).
- Endpoint extra `get_assignees_select` (usuarios activos de la clínica para "Asignar"), con el permiso de ver (330).
- `get_account` va con el permiso de ver (330) y no con el de conectar (333): la bandeja necesita saber si hay número conectado y si es el simulado. Las credenciales nunca vuelven.
- `link_conversation` y `assign_conversation` aceptan `null` para quitar el propietario o la asignación.
- **No se construyó** crear un propietario desde la bandeja (decisión 4): se liga a uno existente; crearlo queda pendiente.
- El simulado devuelve los envíos aceptados ya **entregados** (`DELIVERED`, decisión 10), con un `state` opcional en la respuesta del puerto; no simula "leído", para que la pantalla no muestre como leído algo que nadie vio.
- Recordatorios (decisión 2): con la cuenta `ACTIVE`, el aviso por WhatsApp sale por el puerto de la bandeja y queda como saliente `TEMPLATE` con `rem_id`; **desconectar la cuenta no apaga el canal WhatsApp de los recordatorios** (decisión 8): vuelve a salir por el canal de los recordatorios, como antes de la fase 13. Un recordatorio fallido no se reintenta desde la bandeja (se reenvía desde Recordatorios, con su propio aviso).
- **No se construyó** la columna "WhatsApp conectado" en el listado de clínicas de la plataforma (decisión 8); queda pendiente.


## Fuentes

- Meta, precios de la WhatsApp Business Platform: https://developers.facebook.com/docs/whatsapp/pricing
- Meta, cambios de precios (mensajes de servicio desde el 1 de octubre de 2026, Colombia el 1 de enero de 2027): https://developers.secure.facebook.com/docs/whatsapp/pricing/updates-to-pricing
- Meta, socios y Tech Provider: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/overview/
- Meta, conectar clientes como Tech Provider: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider
- Meta, coexistencia con la app de WhatsApp Business: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users
- Tarifas de Colombia (calculadora de terceros, revisada el 2026-12-18): https://srileo.com/tools/whatsapp-api-pricing-calculator/colombia/
- Twilio, precio de WhatsApp: https://www.twilio.com/en-us/whatsapp/pricing
