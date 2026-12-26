# ADR-0018: Recordatorios al propietario (citas y próximas vacunas)

## Estado

`Aceptado` el 2026-12-25: Juan aprobó los valores de "Decisiones tomadas con Juan" ("lo apruebo asi", 2026-12-25). Siguen abiertas las preguntas de "Decisiones que solo toma Juan". La fase se construye y se prueba con un **canal simulado**, como el proveedor DIAN de [ADR-0017](0017-billing.md); el canal real espera esas respuestas.

## Fecha

2026-12-24

## Contexto

Juan aprobó armar el plan de la fase 11 ("Sí, arma el plan", 2026-12-24) a partir de la revisión de faltantes por módulo del mismo día. Lo primero de la agenda y de la vacunación es avisarle al propietario: sin recordatorio, las citas se olvidan y las vacunas se atrasan. [ADR-0007](0007-owners.md) ya guarda los canales que el propietario autoriza (correo, SMS, WhatsApp) "para conectar los recordatorios después sin cambiar el modelo"; [ADR-0013](0013-appointments.md) los deja en sus brechas.

**Fuera de este ADR:** confirmar o cancelar la cita respondiendo el mensaje, agenda en línea para propietarios, campañas o mensajes promocionales (exigen otro consentimiento y otras reglas de WhatsApp), SMS, recordatorios de desparasitación (el tipo no existe), mensajes al personal y notificaciones dentro de la app (`app/notifications`, [ARCHITECTURE](../ARCHITECTURE.md)). La paginación y la búsqueda del listado siguen [DEC-013](../decisiones/DEC-013-paginacion.md), [DEC-022](../decisiones/DEC-022-filtros-listados.md) y [DEC-023](../decisiones/DEC-023-indices-catalogos.md); el aislamiento entre clínicas, [ADR-0015](0015-multiClinic.md) y [DEC-045](../decisiones/DEC-045-alcance-clinica-central.md).

## Problema

1. Qué se recuerda, a quién y cuándo.
2. Por qué canal, respetando lo que el propietario autorizó (Ley 1581 de 2012).
3. Cómo se envía sin bloquear la operación de la clínica, sin mandar dos veces el mismo aviso y reintentando cuando el servicio externo falla.
4. Cómo se construye y se prueba antes de elegir el servicio de correo o de WhatsApp.

## Estado actual

**CONFIRMADO** en el código el 2026-12-24 (`main` en `109c6f7`):

- No hay envío de correo, WhatsApp ni SMS. No hay `nodemailer` ni otra librería de mensajería. La única integración externa es el proveedor de factura electrónica, detrás de un adaptador con un simulado (`billing/electronicDocuments/providers.js`, `simulatedProvider.js`).
- `tbl_data_consents` guarda por propietario `dco_channel_email`, `dco_channel_sms` y `dco_channel_whatsapp`; vale el consentimiento más reciente sin revocar ([ADR-0007](0007-owners.md), decisión 4). Revocar deja de autorizar todos los canales.
- `tbl_owners` tiene `own_mobile` obligatorio y `own_email` opcional.
- `tbl_appointments` guarda inicio y fin en UTC, veterinario, mascota, tipo (`CONSULTATION`, `CONTROL`, `VACCINATION`) y estado (`SCHEDULED`, `CONFIRMED`, `ATTENDED`, `NO_SHOW`, `CANCELLED`).
- `tbl_vaccinations.vac_next_dose_date` (fecha, con índice) guarda la próxima dosis sugerida y editable ([ADR-0011](0011-vaccinations.md)).
- `server/src/cron/` existe con `node-cron` y una tarea (`billing-retry`) que recorre las clínicas con `runWithoutClinicScope` para listar y trabaja cada una dentro de `runInClinicScope`.
- `common/utils/secrets.utils.js` cifra con AES-256-GCM (llave `BILLING_SECRETS_KEY`).
- Cada clínica tiene su zona horaria (`cli_timezone`).

**Marco de los canales** (INFERIDO de fuentes públicas; lo confirma el proveedor que se elija):

- **WhatsApp Business** (la API de Meta, directa o por un proveedor como Twilio o 360dialog): un mensaje que inicia la empresa solo puede usar **plantillas aprobadas por Meta**, con variables. Meta cobra por mensaje según la categoría (los recordatorios son de "utilidad"). Cada número que envía se registra y se verifica a nombre de una empresa.
- **Correo transaccional** (Amazon SES, Brevo, SendGrid, Resend u otro, o SMTP): cobra por volumen, varios tienen un plan gratis pequeño, y exige verificar el dominio que envía para no caer en spam.

## Decisión

1. **Módulo nuevo `clinical/reminders`** (prefijo `/api/clinical/reminders/`, pantalla en `client/src/views/clinical/reminders/`), en el área `clinical` que ya existe ([DEC-042](../decisiones/DEC-042-area-clinical.md)). Rango de permisos 310–319 ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)).

2. **Dos tipos de recordatorio:**
   - `APPOINTMENT`: cita agendada o confirmada. Sale **24 horas antes** del inicio (editable por clínica, de 2 a 72 horas). Si la cita se agenda con menos anticipación, sale en la siguiente corrida, salvo que falten menos de 2 horas.
   - `VACCINE_DUE`: próxima dosis de una vacunación **cerrada**. Sale **7 días antes** de `vac_next_dose_date` (editable, de 1 a 30 días). No sale si la mascota falleció o está inactiva, si el propietario está inactivo, si la vacunación se anuló o si ya hay una vacunación cerrada posterior de la misma vacuna para esa mascota.
   - Un aviso por cita y uno por próxima dosis. Reprogramar una cita a otra fecha genera el aviso de la fecha nueva (el anterior se cancela si no había salido); cancelarla o marcarla atendida cancela el pendiente.

3. **Solo por un canal que el propietario autorizó** (Ley 1581): se lee su consentimiento vigente en el momento de enviar, no al crear el aviso. Sin canal autorizado, sin dato de contacto (correo vacío) o con el consentimiento revocado, el aviso queda `SKIPPED` con el motivo y no se envía. Nunca se envía por un canal no autorizado aunque la clínica lo tenga activo.

4. **Canales de la fase: correo y WhatsApp.** SMS queda fuera (el consentimiento ya guarda el canal; se suma con otro adaptador). La clínica activa los canales que usa y elige uno **preferido**. Cada aviso sale por **un solo canal**: el preferido si el propietario lo autorizó, si no el otro activo y autorizado. Sin respaldo automático al otro canal cuando uno falla, para no mandar el mismo mensaje dos veces.

5. **Textos fijos con variables, iguales para todas las clínicas:** nombre de la clínica, nombre de la mascota, fecha y hora en la zona de la clínica, veterinario, tipo de cita, vacuna, teléfono de la clínica. Se fijan en el código porque WhatsApp solo acepta plantillas aprobadas y porque así se revisan una vez. Cada mensaje cierra con "Si no quieres recibir estos mensajes, avísale a la clínica." La clínica no edita los textos en esta fase.

6. **Ventana de envío** por clínica: por defecto de 8:00 a 20:00 en su hora local. Un aviso que vence de noche sale al abrir la ventana del día siguiente, salvo que ya no tenga sentido (la cita empieza antes): entonces queda `SKIPPED`.

7. **Registro de cada aviso** en `tbl_reminders` (prefijo `rem`, con `cli_id`): tipo, cita o vacunación de origen, propietario, mascota, canal, destino usado (correo o número), fecha programada, texto enviado, estado, intentos, último error, identificador del proveedor y fecha de envío. Estados:
   - `PENDING` → `SENT` (el proveedor lo aceptó) | `FAILED` (falla definitiva, por ejemplo número sin WhatsApp) | `SKIPPED` (sin consentimiento, sin contacto, ya no aplica) | `CANCELLED` (la cita cambió o se canceló antes del envío).
   - Una falla pasajera deja el aviso `PENDING` con el error y se reintenta hasta 3 veces; a la tercera queda `FAILED`.
   - Un `UNIQUE` sobre el tipo, el origen y la fecha objetivo garantiza en la BD que **un mismo aviso no se crea dos veces**, aunque dos corridas se crucen.

8. **Envío por una tarea programada y después del commit** ([`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md)), como la factura electrónica:
   - Tarea `reminders-dispatch` en `server/src/cron/` cada **15 minutos** (`CRON_REMINDERS`). Lista las clínicas con recordatorios activos (única lectura entre clínicas) y trabaja cada una dentro de `runInClinicScope`.
   - Por clínica: (a) en una transacción crea los avisos que ya vencieron y no existen; (b) después del commit envía cada `PENDING` vencido dentro de la ventana y guarda el resultado. Un fallo de una clínica no detiene a las demás.
   - Agendar, reprogramar o cancelar una cita **no envía nada** en la petición: la próxima corrida lo resuelve. Lo único que hace la petición es cancelar el aviso pendiente de una cita que cambió, en su misma transacción.
   - Cada envío lleva la referencia del aviso (`rem_id`) para que un reintento no duplique el mensaje cuando el proveedor lo permite.

9. **Puerto y adaptadores** dentro del módulo: `reminders/channels.js` define la operación "enviar mensaje" (canal, destino, plantilla y variables) y elige el adaptador por configuración; `reminders/simulatedChannel.js` responde como un proveedor (aceptado, rechazado o caído, según las credenciales de prueba, igual que el simulado de la DIAN) y guarda el texto en el aviso para verlo en pantalla. **Toda la fase se construye y se prueba con el simulado**; los adaptadores reales se escriben cuando Juan elija los servicios. Si más adelante la recuperación de contraseña por correo (DEC-004) necesita el mismo canal, el puerto se mueve a `common/services/` con una propuesta.

10. **Configuración por clínica** en `tbl_reminder_settings` (prefijo `rst`, una fila por clínica): activado (por defecto **apagado**), canales activos, canal preferido, horas antes de la cita, días antes de la vacuna, ventana de envío y las credenciales del proveedor **cifradas** con `secrets.utils.js` y una llave propia, `MESSAGING_SECRETS_KEY`, que el aprovisionador de desarrollo genera ([DEC-037](../decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)). Las credenciales nunca vuelven a la pantalla. Activar exige una prueba de envío exitosa al correo o al número de la clínica.

11. **Pantallas:**
    - **Recordatorios** (menú Clínica): listado con filtros por estado, tipo, canal y fechas; botón "Reenviar" en los `FAILED` y "No enviar" en los `PENDING`.
    - **Configuración de recordatorios** dentro de la pantalla de la clínica.
    - En el detalle de la cita y en la ficha de la mascota: el estado del aviso ("Recordatorio enviado por WhatsApp el …", "No se envió: el propietario no autorizó ningún canal").
    - En el inicio, a quien puede reenviar: los avisos fallidos de las últimas 48 horas.

12. **Sin dependencias nuevas en esta fase.** El simulado no necesita librerías; casi todos los servicios de correo y WhatsApp tienen API HTTP que se llama con `fetch` de Node. Si Juan elige correo por SMTP, el adaptador agrega `nodemailer` con su propia aprobación.

13. **Varias clínicas** ([ADR-0015](0015-multiClinic.md), decisión 8): `tbl_reminders` y `tbl_reminder_settings` llevan `cli_id NOT NULL`, entran en `CLINIC_SCOPED_MODELS` en la misma migración y sus índices empiezan por `cli_id`; las FK a cita, vacunación, propietario y mascota son compuestas con `cli_id`. Cada clínica envía con su nombre y su teléfono. La suite de aislamiento cubre los endpoints nuevos. La plataforma no ve los avisos.

### Decisiones tomadas con Juan

Propuestas el 2026-12-24 y aprobadas por Juan el 2026-12-25.

| # | Pregunta | Valor por defecto | Decisión |
| --- | --- | --- | --- |
| 1 | Qué se recuerda | Citas agendadas o confirmadas y próximas dosis de vacunas cerradas | 2 |
| 2 | Cuándo | Cita: 24 horas antes. Vacuna: 7 días antes. Editable por clínica | 2 |
| 3 | Por dónde | Solo canales que el propietario autorizó; un canal por aviso, el preferido de la clínica | 3, 4 |
| 4 | Canales | Correo y WhatsApp; SMS fuera | 4 |
| 5 | Textos | Fijos en el código, con variables, iguales para todas las clínicas | 5 |
| 6 | Horario de envío | De 8:00 a 20:00 hora de la clínica | 6 |
| 7 | Cómo se envía | Tarea cada 15 minutos, después del commit, hasta 3 intentos; un mismo aviso no se crea dos veces | 7, 8 |
| 8 | Respuestas del propietario | No se leen: el mensaje es informativo. *Reemplazada el 2026-12-26 por [ADR-0023](0023-conversations.md): lo que el propietario conteste llega a la bandeja de WhatsApp* | — |
| 9 | Activación | Apagado por defecto; la clínica lo activa después de una prueba de envío | 10 |
| 10 | Matriz de permisos | La de "Autorización" | — |

### Decisiones que solo toma Juan

No bloquean construir la fase con el canal simulado; bloquean los adaptadores reales y salir a producción con recordatorios.

| # | Pregunta | Qué depende de la respuesta |
| --- | --- | --- |
| A | **Canal:** solo correo, solo WhatsApp o los dos. El correo es más barato y más fácil de arrancar; WhatsApp es el que más leen los propietarios en Colombia, pero cada mensaje se paga y las plantillas las aprueba Meta | Qué adaptadores se escriben y qué ve la clínica en la configuración |
| B | **Proveedor:** para correo, por ejemplo Amazon SES, Brevo, SendGrid o Resend (o un SMTP); para WhatsApp, la API de Meta directa o un intermediario como Twilio o 360dialog. Hay que comparar precio por mensaje, ambiente de pruebas, plantillas y soporte para varias empresas | El adaptador real y los campos de la configuración |
| C | **Quién paga y a nombre de quién:** una cuenta tuya de plataforma que envía a nombre de cada clínica (el costo va en tu precio), o cada clínica con su cuenta, su dominio de correo y su número de WhatsApp, pegando sus credenciales. Esta sesión no abre cuentas ni contrata servicios | Quién carga las credenciales (Administrador de la clínica o plataforma) y desde qué remitente sale cada mensaje |

## Justificación

- El modelo de consentimiento ya existe; leerlo al enviar respeta una revocación de última hora.
- Separar el aviso (fila en la BD) del envío (después del commit) sigue el patrón ya probado de la factura electrónica: la agenda no depende de que el proveedor responda.
- El `UNIQUE` del aviso hace inofensivo que la tarea corra dos veces o se solape con un reintento.
- Construir con un simulado deja la fase terminada y probada mientras Juan decide canal, proveedor y costos.

## Alternativas consideradas

### Enviar en la misma petición que agenda la cita

Avisa al instante, pero mete un servicio externo en la operación de la recepción: si el proveedor tarda o falla, agendar se vuelve lento o falla. Contradice [`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md).

### Una cola de mensajes (Redis, BullMQ)

Más control de reintentos, pero agrega infraestructura y dependencias para un volumen que la tabla y una tarea cada 15 minutos cubren.

### Textos editables por clínica

Más flexible, pero cada texto de WhatsApp necesita su plantilla aprobada por Meta y cada clínica tendría que pasar esa aprobación. Se puede sumar después para el correo.

### Mandar por todos los canales autorizados

Más probable que se lea, pero duplica el costo y molesta al propietario. Un canal preferido basta.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_reminder_settings }o--|| tbl_clinics : "cli_id"
  tbl_reminders }o--|| tbl_clinics : "cli_id"
  tbl_reminders }o--o| tbl_appointments : "apt_id"
  tbl_reminders }o--o| tbl_vaccinations : "clr_id (vacunación)"
  tbl_reminders }o--|| tbl_owners : "own_id"
  tbl_reminders }o--|| tbl_pets : "pet_id"
```

```mermaid
sequenceDiagram
  participant Cron as reminders-dispatch (cada 15 min)
  participant BD
  participant Canal as Adaptador (simulado o real)
  Cron->>BD: crear avisos vencidos que no existen (transacción, UNIQUE)
  Cron->>BD: leer PENDING vencidos dentro de la ventana
  loop cada aviso
    Cron->>BD: leer consentimiento vigente
    alt canal autorizado
      Cron->>Canal: enviar(plantilla, variables, referencia rem_id)
      Canal-->>Cron: aceptado / rechazado / error
      Cron->>BD: SENT / FAILED / PENDING con error
    else sin canal o sin contacto
      Cron->>BD: SKIPPED con motivo
    end
  end
```

## Reglas de negocio

- Nunca se envía por un canal que el propietario no autorizó o que revocó (DOM-27, nueva).
- Un mismo aviso se crea una sola vez (DOM-28, nueva, con `UNIQUE`).
- Un aviso de una cita cancelada, atendida o reprogramada que no haya salido se cancela en la misma transacción del cambio de la cita.
- No se envía fuera de la ventana de la clínica.
- El texto enviado se guarda en el aviso como evidencia.

## Seguridad

- Credenciales del proveedor cifradas con `MESSAGING_SECRETS_KEY`; nunca vuelven al cliente ni a los registros.
- El destino (correo o número) se toma del propietario en el momento de enviar; un dato escrito en la petición nunca es destino.
- Los mensajes no llevan datos clínicos (diagnósticos, medicamentos): solo la cita o la vacuna y la clínica.
- El texto guardado y el destino son datos personales: se ven solo con `clinical.reminders.view` y dentro de la clínica.

## Autorización

Rango 310–319, página 310 "Recordatorios" en el grupo Clínica.

| Permiso | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| `clinical.reminders.view` (ver avisos y su estado) | Sí | Sí | Sí |
| `clinical.reminders.resend` (reenviar un fallido, no enviar un pendiente) | Sí | No | Sí |
| `clinical.reminders.settings` (configuración, credenciales, prueba de envío) | Sí | No | No |

## Auditoría

Bitácora en la configuración (activar, canales, tiempos; las credenciales como "cambiadas", sin valor) y en reenviar o no enviar un aviso. El envío de la tarea no escribe bitácora: el aviso mismo es la evidencia (estado, intentos, fecha, texto), con autor de sistema.

## Validaciones

Horas antes de la cita de 2 a 72; días antes de la vacuna de 1 a 30; ventana con inicio antes del fin, entre 6:00 y 22:00; canal preferido entre los activos; al menos un canal activo para activar.

## Integridad de datos

`UNIQUE (rem_type, rem_source_id, rem_target_date)`; `CHECK` de tipo, canal y estado; `CHECK` de que un aviso `APPOINTMENT` tiene cita y uno `VACCINE_DUE` tiene vacunación; FK compuestas con `cli_id`.

## Transacciones

Crear los avisos de una clínica: una transacción, sin bloqueos de entidades (el `UNIQUE` resuelve el cruce). Guardar el resultado de cada envío: una actualización por aviso, condicionada a que siga `PENDING`. Cancelar el aviso al cambiar una cita: dentro de la transacción de la cita, que ya bloquea la MASCOTA y al veterinario.

## Concurrencia

Dos corridas a la vez: `noOverlap` de `node-cron` en un proceso y el `UNIQUE` entre procesos. Un envío y un "No enviar" a la vez: la actualización condicionada a `PENDING` deja ganar a uno solo.

## Fuente de verdad

La cita y la vacunación dicen qué se debe avisar; el consentimiento dice por dónde; el aviso dice qué se envió.

## Inmutabilidad

Un aviso `SENT`, `FAILED`, `SKIPPED` o `CANCELLED` no cambia, salvo "Reenviar" sobre un `FAILED`, que crea un aviso nuevo ligado al anterior.

## Consecuencias

### Positivas

- Menos inasistencias y vacunas atrasadas, con evidencia de cada aviso.
- Respeta el consentimiento sin pasos manuales.
- La agenda no depende del proveedor.

### Negativas

- Un aviso puede salir hasta 15 minutos tarde.
- WhatsApp tiene costo por mensaje y trámite con Meta.
- Los textos no se personalizan por clínica.

## Riesgos

- Mensajes en spam si el dominio de correo no se verifica: lo cubre la configuración del proveedor (pregunta B).
- Número equivocado del propietario: el mensaje llega a otra persona; el texto no lleva datos clínicos.
- Cambio de reglas o precios de WhatsApp: el adaptador lo aísla.

## Impacto técnico

### Frontend

Pantalla Recordatorios, sección de configuración en la clínica, estado del aviso en la cita y en la ficha de la mascota, indicador en el inicio.

### Backend

Módulo `clinical/reminders` (servicio, términos, puerto, simulado), tarea `reminders-dispatch`, cancelación del aviso desde `appointments.service.js`.

### Base de datos

`tbl_reminder_settings`, `tbl_reminders`; páginas y permisos 310–319.

### Infraestructura

Variable `MESSAGING_SECRETS_KEY` y `CRON_REMINDERS`; los adaptadores reales necesitan salida a internet hacia el proveedor elegido.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Recordatorios | No existen | Avisos de cita y vacuna por correo o WhatsApp, con consentimiento | Todo |
| Canal real | No existe | Adaptador del proveedor elegido | Espera las preguntas A, B y C |

## Brechas identificadas

Confirmar la cita respondiendo el mensaje; SMS; textos por clínica; recordatorios de desparasitación; agenda en línea.

## Plan de implementación

Fase 11, bloque D, en [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-25 | Alta: avisos de cita y de vacuna con consentimiento, configuración, tarea programada y canal simulado (fase 11, bloque D) | [`0018-reminders/2026-12-25-alta/`](0018-reminders/2026-12-25-alta/01-implementacion.md) | Terminado con el canal simulado; el canal real espera las preguntas A, B y C |
| 2026-12-26 | Con la cuenta de WhatsApp de la clínica conectada ([ADR-0023](0023-conversations.md), decisión 2), el canal WhatsApp sale por el puerto de la bandeja y cada aviso queda como plantilla en la conversación del propietario; sin cuenta activa, por el canal de los recordatorios. La decisión 8 de la tabla ("Respuestas del propietario no se leen") queda reemplazada: las respuestas llegan a la bandeja | [`0023-conversations/2026-12-26-alta/`](0023-conversations/2026-12-26-alta/01-implementacion.md) | Terminado con el proveedor simulado |

## ADR relacionados

[ADR-0007](0007-owners.md) (consentimiento), [ADR-0011](0011-vaccinations.md) (próxima dosis), [ADR-0013](0013-appointments.md) (citas), [ADR-0015](0015-multiClinic.md) (varias clínicas), [ADR-0017](0017-billing.md) (patrón de adaptador y envío después del commit), [ADR-0019](0019-schedules.md) (horario de atención).

## Referencias

Ley 1581 de 2012; [`ASYNC_OPERATION`](../patterns/ASYNC_OPERATION.md); documentación pública de la API de WhatsApp Business (plantillas y precios por mensaje).
