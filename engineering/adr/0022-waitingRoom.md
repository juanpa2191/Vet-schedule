# ADR-0022: Sala de espera (llegó, en atención)

## Estado

`Aceptado` el 2026-12-25: Juan aprobó los valores de "Decisiones tomadas con Juan" tal cual ("Aprobar así", 2026-12-25). Cambia la decisión 2 de [ADR-0013](0013-appointments.md) (estados de la cita): agrega el estado `ARRIVED` y las citas sin agendar ("llegó sin cita"). Implementado el 2026-12-25 en la fase 12, bloque C (ver "Cambios").

## Fecha

2026-12-25

## Contexto

Juan pidió armar la fase 12 ("Arma la fase 12", 2026-12-25), que incluye la sala de espera. Hoy la agenda sabe quién está citado, pero no quién ya llegó: la recepción le avisa al veterinario de palabra, nadie sabe cuánto lleva esperando cada paciente y el que llega sin cita no aparece en ningún lado hasta que se abre su consulta.

**Fuera de este ADR:** pantalla para la sala (un televisor con turnos), llamar al propietario por su celular, triaje con escala de gravedad, tiempo real con Socket.IO (no implementado, [ARCHITECTURE](../ARCHITECTURE.md)) y agenda en línea para propietarios.

## Problema

1. Cómo marca la recepción que un paciente llegó, y cómo lo deshace si se equivocó.
2. Qué pasa con quien llega sin cita.
3. Cómo ve todo el equipo, en una sola pantalla, quién espera, desde cuándo, quién está en atención y quién ya se puede cobrar.

## Estado actual

**CONFIRMADO** en el código el 2026-12-25 (`main` en `f54163f`):

- Estados de la cita: `SCHEDULED`, `CONFIRMED`, `ATTENDED`, `NO_SHOW`, `CANCELLED`; `ATTENDED`, `NO_SHOW` y `CANCELLED` son terminales (`appointmentsTerms.js`, `ck_appointments_state`).
- **Atender** (`SCHEDULED` o `CONFIRMED` → `ATTENDED`) crea en la misma transacción la consulta o la vacunación ligada (`clr_id_attention`), bajo `MASCOTA → CITA` ([ADR-0013](0013-appointments.md)). Ese registro nace **abierto** y queda abierto hasta que el veterinario lo cierra.
- El veterinario es obligatorio en la cita; dos citas activas del mismo veterinario no se cruzan (DOM-06) y la cita cabe en el horario (DOM-29, [ADR-0019](0019-schedules.md)).
- El Auxiliar agenda, confirma, reprograma y cancela, pero no atiende (permiso 304).
- El historial de la cita (`tbl_appointment_history`) admite las acciones `CREATE`, `EDIT`, `RESCHEDULE`, `CONFIRM`, `ATTEND`, `NO_SHOW`, `CANCEL`.
- El inicio muestra los registros abiertos del veterinario; el botón "Cobrar" ya existe en la cita atendida ([ADR-0017](0017-billing.md)).

## Decisión

1. **Estado nuevo `ARRIVED` ("En sala")** entre agendada o confirmada y atendida:

   | Acción | Desde | Hacia | Guardas (bajo bloqueo de la `CITA`) |
   | --- | --- | --- | --- |
   | `check_in_appointment` (llegó) | `SCHEDULED`, `CONFIRMED` | `ARRIVED` | Solo el día de la cita, en la zona de la clínica; guarda la hora de llegada |
   | `undo_check_in_appointment` (deshacer) | `ARRIVED` | el estado anterior (`SCHEDULED` o `CONFIRMED`) | El mismo día; borra la hora de llegada |
   | `attend_appointment` | `SCHEDULED`, `CONFIRMED`, **`ARRIVED`** | `ATTENDED` | Como hoy |
   | `cancel_appointment` | `SCHEDULED`, `CONFIRMED`, **`ARRIVED`** | `CANCELLED` | Motivo obligatorio (por ejemplo, "Se fue sin ser atendido") |
   | `mark_no_show_appointment` | `SCHEDULED`, `CONFIRMED` | `NO_SHOW` | Como hoy; una cita en sala no es inasistencia |

   Una cita en sala sigue siendo una cita activa: cuenta para los cruces del veterinario (DOM-06) y se puede reprogramar solo si se deshace la llegada.

2. **"En atención" no es un estado nuevo: se deduce.** Una cita `ATTENDED` cuyo registro ligado sigue **abierto** está en atención; con el registro **cerrado**, está atendida. Así la verdad está en un solo lugar (el registro clínico) y nadie tiene que acordarse de "terminar" la cita.

3. **Llegó sin cita:** la recepción registra la llegada de una mascota sin cita con el veterinario que la va a ver, el tipo y el motivo. Se crea una cita con `apt_walk_in = 1`, inicio = ahora, 30 minutos, directamente en `ARRIVED`. Esa cita:
   - **no se valida contra el horario ni contra los cruces** del veterinario (no reserva un hueco: entra a la fila);
   - no genera recordatorio;
   - se atiende, se cancela y se cobra como cualquier otra.

   DOM-06 pasa a decir "dos citas **agendadas** activas del mismo veterinario no se cruzan".

4. **Urgente:** al marcar la llegada (o después, mientras espera) la recepción puede marcar la cita como urgente (`apt_urgent`). Las urgentes van primero en la sala; el resto, por hora de llegada.

5. **Pantalla "Sala de espera"** (`client/src/views/clinical/appointments/WaitingRoomPage.jsx`, página 309 en el grupo Clínica), con las citas del día de la clínica en cuatro columnas (en el celular, cuatro pestañas):
   - **Por llegar:** agendadas y confirmadas de hoy, con la hora; botón "Llegó".
   - **En sala:** con la foto de la mascota ([ADR-0020](0020-attachments.md)), el propietario, el veterinario, la hora de llegada y **los minutos que lleva esperando**; urgentes primero; botones "Atender" (quien tiene el permiso), "Deshacer" y "Se fue".
   - **En atención:** con el veterinario y desde qué hora; abre el registro.
   - **Atendidos hoy:** con el botón "Cobrar" de la caja si la cita no tiene venta.

   Botón "Llegó sin cita" arriba. Filtro por veterinario; cada veterinario ve primero los suyos. La pantalla **se actualiza sola cada 30 segundos** y al volver a la pestaña; sin Socket.IO.

6. **Inicio:** una tarjeta con cuántos esperan y la espera más larga, que lleva a la sala.

7. **Recordatorios:** marcar la llegada cancela el recordatorio pendiente de la cita, como ya lo hacen atender y cancelar ([ADR-0018](0018-reminders.md)).

8. **Varias clínicas:** sin tablas nuevas; las columnas nuevas viven en `tbl_appointments`, que ya tiene `cli_id`. La suite de aislamiento cubre las acciones nuevas y el listado de la sala.

### Decisiones tomadas con Juan

| # | Pregunta | Valor por defecto | Decisión |
| --- | --- | --- | --- |
| 1 | Estados | Uno nuevo, "En sala"; "En atención" se deduce del registro abierto | 1, 2 |
| 2 | Quién marca la llegada | Administrador, Veterinario y Auxiliar | — |
| 3 | Llegó sin cita | Sí, con veterinario obligatorio, sin validar horario ni cruces | 3 |
| 4 | Orden de la sala | Urgentes primero, luego por llegada | 4 |
| 5 | Actualización | Cada 30 segundos, sin tiempo real | 5 |
| 6 | Se fue sin ser atendido | Cancelar con motivo | 1 |

## Justificación

- Un solo estado nuevo, con "en atención" deducido, evita una transición más que se olvida y deja la verdad en el registro clínico.
- La llegada sin cita como cita marcada reutiliza atender, cobrar y el historial, sin una tabla de fila aparte.
- Sacar la llegada sin cita de los cruces y del horario refleja lo real: no reservó un hueco, espera turno.
- Treinta segundos alcanzan para una sala de espera y no exigen montar Socket.IO.

## Alternativas consideradas

### Dos estados nuevos, "En sala" y "En atención"

Más explícito en la cita, pero alguien tiene que mover la cita a "atendida" al terminar (o se amarra al cierre del registro, con dos verdades que se pueden contradecir).

### Tabla aparte para la fila (`tbl_waiting_room`)

Permite gente sin mascota registrada, pero duplica datos de la cita y obliga a convertir la fila en cita al atender.

### Llegada sin cita sin veterinario ("el primero libre")

Más fiel en clínicas grandes, pero la cita exige veterinario en todo el código (calendario, recordatorios, caja). La recepción puede cambiar el veterinario mientras espera.

## Modelo arquitectónico

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED : agendar
  [*] --> ARRIVED : llegó sin cita
  SCHEDULED --> CONFIRMED : confirmar
  SCHEDULED --> ARRIVED : llegó
  CONFIRMED --> ARRIVED : llegó
  ARRIVED --> SCHEDULED : deshacer
  ARRIVED --> CONFIRMED : deshacer
  SCHEDULED --> ATTENDED : atender
  CONFIRMED --> ATTENDED : atender
  ARRIVED --> ATTENDED : atender
  ARRIVED --> CANCELLED : se fue
  SCHEDULED --> CANCELLED : cancelar
  CONFIRMED --> CANCELLED : cancelar
  SCHEDULED --> NO_SHOW : inasistencia
  CONFIRMED --> NO_SHOW : inasistencia
```

`tbl_appointments` gana `apt_arrived_at timestamp NULL`, `apt_walk_in tinyint(1) NOT NULL DEFAULT 0` y `apt_urgent tinyint(1) NOT NULL DEFAULT 0`.

## Reglas de negocio

- Una cita en sala tiene hora de llegada; una que nunca llegó no la tiene (`CHECK`).
- Una llegada sin cita nace en sala y nunca estuvo agendada.
- DOM-06 se ajusta: aplica a citas agendadas (`apt_walk_in = 0`).

## Seguridad

Sin datos nuevos. La sala muestra solo nombre de la mascota, propietario, veterinario y motivo corto, como la agenda.

## Autorización

| Permiso | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| `clinical.appointments.checkIn` (308: llegó, deshacer, llegó sin cita, urgente) | Sí | Sí | Sí |
| Ver la sala | Con `clinical.appointments.view` (300) | Sí | Sí |

Atender, cancelar y cobrar siguen con sus permisos de hoy.

## Auditoría

Historial de la cita con las acciones nuevas `CHECK_IN`, `UNDO_CHECK_IN` y `URGENT`, y la llegada sin cita como `CREATE` con la marca; bitácora como hoy.

## Validaciones

Llegada solo el día de la cita en la zona de la clínica; motivo de la llegada sin cita de 3 a 300 caracteres; el veterinario de la llegada sin cita activo y con tarjeta profesional; la mascota no fallecida.

## Integridad de datos

`ARRIVED` en `ck_appointments_state`; acciones nuevas en `ck_appointment_history_action`; `CHECK ((apt_state = 'ARRIVED') ⇒ apt_arrived_at IS NOT NULL)`; `CHECK` de `apt_walk_in` y `apt_urgent` en (0, 1); índice `(cli_id, apt_state, apt_start)` para la sala del día.

## Transacciones

Llegó, deshacer y urgente bloquean la `CITA`; la llegada sin cita bloquea la `MASCOTA` y crea la cita; atender desde la sala usa la transacción de hoy (`MASCOTA → CITA`, crea el registro). Sin entidades nuevas en `LOCK_ORDER`.

## Concurrencia

Dos recepcionistas que marcan la misma llegada se serializan por la `CITA`: la segunda recibe "La cita ya está en sala". Atender y "se fue" a la vez: gana el primero; el otro recibe 409 con el estado actual.

## Fuente de verdad

La cita dice quién llegó y cuándo; el registro clínico dice si sigue en atención.

## Inmutabilidad

Las terminales siguen siendo terminales; la hora de llegada solo se borra al deshacer el mismo día.

## Consecuencias

### Positivas

- Recepción y veterinarios ven la misma fila, con tiempos de espera.
- La llegada sin cita queda registrada desde que entra por la puerta.

### Negativas

- Una transición más en la agenda y una excepción en DOM-06.

## Riesgos

- Si el veterinario no cierra el registro, el paciente sigue "en atención": la pantalla muestra desde qué hora y el inicio ya lista los registros abiertos.

## Impacto técnico

### Frontend

Pantalla Sala de espera; botón "Llegó" en el detalle de la cita y en el calendario; diálogo "Llegó sin cita"; marca "En sala" y "Urgente" en el calendario; tarjeta en el inicio.

### Backend

Tres acciones nuevas en `clinical/appointments` (llegó, deshacer, urgente), la llegada sin cita, `list_waiting_room` y `attend` desde `ARRIVED`; excepción de la llegada sin cita en `assertSlot` y en `assertWithinSchedule`; cancelar el recordatorio al marcar la llegada.

### Base de datos

Tres columnas y un índice en `tbl_appointments`; amplía dos `CHECK`; permiso 308 y página 309.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Llegada | No se registra | Estado "En sala" con hora | Estado y acciones |
| Sin cita | No existe | Cita marcada que entra a la fila | Acción y excepciones |
| Fila | No existe | Pantalla del día con tiempos | Pantalla y listado |

## Brechas identificadas

Pantalla para la sala; llamar por SMS o WhatsApp al propietario; triaje con escala; tiempo real.

## Plan de implementación

Fase 12, bloque C, en [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-25 | Alta: estado "En sala", llegó, deshacer, urgente, llegada sin cita, pantalla Sala de espera y tarjeta del inicio (fase 12, bloque C) | [`0022-waitingRoom/2026-12-25-alta/`](0022-waitingRoom/2026-12-25-alta/01-implementacion.md) | Terminado |

## ADR relacionados

[ADR-0013](0013-appointments.md) (cambia su decisión 2), [ADR-0019](0019-schedules.md) (excepción de la llegada sin cita), [ADR-0018](0018-reminders.md), [ADR-0017](0017-billing.md) (cobrar), [ADR-0020](0020-attachments.md) (foto).

## Referencias

[`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md); [`STATE_MACHINE`](../patterns/STATE_MACHINE.md); DOM-06, DOM-29.
