# ADR-0013: Agenda básica (citas)

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19 (ver "Cambios"); recordatorios, horarios de atención y agenda en línea siguen en "Brechas".

## Fecha

2026-12-19

## Contexto

Sin agenda los controles se olvidan. El alcance aprobado pide citas por veterinario con estado, y que el próximo control quede agendado al cerrar la consulta. Los recordatorios automáticos quedaron para después, pero la cita debe guardar lo que necesitarán.

## Problema

Qué estados tiene una cita, cómo se evita que un veterinario tenga dos citas a la misma hora, y cómo se liga la cita con la atención que resultó.

## Estado actual

No existe. **CONFIRMADO**: la plantilla trae un componente de calendario de eventos ([DEC-041](../decisiones/DEC-041-biblioteca-componentes.md)).

## Decisión

1. **Módulo `clinical/appointments`**, nivel 3 con operaciones de nivel 4. Tabla `tbl_appointments` (prefijo `apt`), raíz con `cli_id`: `pet_id`, `use_id_vet`, inicio y fin (UTC), tipo (`CONSULTATION`, `CONTROL`, `VACCINATION`), estado, motivo, comentarios, motivo de cancelación, `clr_id_origin` (la consulta que la generó) y `clr_id_attention` (el registro que resultó al atenderla).
2. **Estados:** `SCHEDULED`, `CONFIRMED`, `ATTENDED`, `NO_SHOW`, `CANCELLED`. *Cambiada por [ADR-0022](0022-waitingRoom.md) (2026-12-25): estado `ARRIVED` ("En sala") con llegó y deshacer, atender y cancelar también desde `ARRIVED`, la inasistencia no; y las llegadas sin cita (`apt_walk_in`), que nacen en sala y no cuentan para los cruces ni el horario.*

   | Acción | Desde | Hacia | Guardas (bajo bloqueo) |
   | --- | --- | --- | --- |
   | `save_appointment` (agendar o reprogramar) | — / `SCHEDULED`, `CONFIRMED` | `SCHEDULED` | Sin cruce con otra cita activa del veterinario; mascota no fallecida; inicio < fin |
   | `confirm_appointment` | `SCHEDULED` | `CONFIRMED` | — |
   | `attend_appointment` | `SCHEDULED`, `CONFIRMED` | `ATTENDED` | Crea la consulta o la vacunación ligada (nivel 4) |
   | `mark_no_show_appointment` | `SCHEDULED`, `CONFIRMED` | `NO_SHOW` | Solo después de la hora de inicio |
   | `cancel_appointment` | `SCHEDULED`, `CONFIRMED` | `CANCELLED` | Motivo obligatorio |

   `ATTENDED`, `NO_SHOW` y `CANCELLED` son terminales. Reprogramar una confirmada la devuelve a `SCHEDULED`.
3. **Sin cruces por veterinario:** dos citas activas (`SCHEDULED` o `CONFIRMED`) del mismo veterinario no se solapan. Se garantiza bloqueando la fila del veterinario (`USUARIO`) antes de validar, porque una restricción de BD no puede expresar el solapamiento de rangos (DOM-06).
4. **Historial** en `tbl_appointment_history` (prefijo `aph`), como pide [`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md).
5. **Duración por defecto de 30 minutos**, editable. Sin horarios de atención configurables en la v1.
6. **Vista de calendario** por día y semana, filtrable por veterinario, con el componente de la plantilla; en el celular, lista del día.

## Justificación

- El bloqueo del veterinario serializa solo lo necesario (agendar para él) y hace confiable la validación de cruces.
- Ligar la cita con la consulta de origen y la atención resultante deja medir controles cumplidos y alimentar recordatorios sin otra migración.

## Alternativas consideradas

### Agenda por franjas fijas (tabla de turnos)

Facilita la unicidad con un `UNIQUE`, pero obliga a configurar horarios y no admite citas de duración distinta.

### Permitir cruces y solo avisar

Más flexible, pero el alcance pide una agenda que evite olvidos y choques.

## Modelo arquitectónico

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
  SCHEDULED --> CONFIRMED: confirm
  CONFIRMED --> SCHEDULED: reprogramar
  SCHEDULED --> ATTENDED: attend
  CONFIRMED --> ATTENDED: attend
  SCHEDULED --> NO_SHOW: mark_no_show
  CONFIRMED --> NO_SHOW: mark_no_show
  SCHEDULED --> CANCELLED: cancel
  CONFIRMED --> CANCELLED: cancel
```

## Reglas de negocio

- DOM-06: sin cruces de citas activas por veterinario.
- DOM-10: sin citas para una mascota fallecida.
- El veterinario de la cita es un usuario activo con el perfil o los permisos de veterinario.

## Seguridad

Alcance de clínica.

## Autorización

Rango 300–309: `clinical.appointments.view`, `create`, `edit`, `confirm`, `attend`, `noShow`, `cancel`.

## Auditoría

Funcional para las transiciones; historial obligatorio.

## Validaciones

Inicio y fin en el mismo día de la clínica (zona horaria de [ADR-0005](0005-clinicSettings.md)); duración entre 5 minutos y 8 horas; motivo de cancelación de 5 a 300 caracteres.

## Integridad de datos

`CHECK` de estado, tipo e inicio < fin; FK a mascota, veterinario y registros; `CHECK` de que `CANCELLED` ⇔ motivo de cancelación.

## Transacciones

Agendar o reprogramar bloquea `USUARIO` (veterinario) y, si existe, `CITA`. Atender bloquea `CITA` y `MASCOTA` y crea el registro clínico en la misma transacción.

## Concurrencia

Dos agendamientos simultáneos para el mismo veterinario y hora: el bloqueo los serializa y el segundo recibe 409 con la cita que choca.

## Fuente de verdad

La cita en la BD; el calendario es una vista.

## Inmutabilidad

Las citas terminales no se editan.

## Consecuencias

### Positivas

- Agenda sin choques, con los datos que necesitarán los recordatorios.

### Negativas

- Agendar para un mismo veterinario se serializa (operación corta, aceptable).

## Riesgos

- Sin horarios configurables se puede agendar a las 3 a. m.: se acepta en la v1.

## Impacto técnico

### Frontend

Calendario por día y semana; diálogo de cita; acciones según `allowedActions`.

### Backend

Módulo `clinical/appointments`; reglas puras en `appointmentsTerms.js`.

### Base de datos

`tbl_appointments`, `tbl_appointment_history`.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Agenda | No existe (hay componente de calendario) | Citas con estados y sin cruces | Todo |

## Brechas identificadas

~~Recordatorios automáticos~~ (ADR-0018) y ~~horarios de atención~~ (ADR-0019), hechos en la fase 11; agenda en línea para propietarios.

## Plan de implementación

Fase 7 de [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: agendar, editar y reprogramar, confirmar, atender (crea la consulta o la vacunación), inasistencia, cancelar, calendario y cierre de consulta con control | [`0013-appointments/2026-12-19-alta/`](0013-appointments/2026-12-19-alta/01-implementacion.md) | Terminado; verificado en vivo por la API, sin prueba en navegador |
| 2026-12-24 | Horario de atención y disponibilidad: cambia la decisión 5 ([ADR-0019](0019-schedules.md), fase 11, bloque B) | [`0019-schedules/2026-12-25-alta/`](0019-schedules/2026-12-25-alta/01-implementacion.md) | Terminado el 2026-12-25 |

## ADR relacionados

[ADR-0005](0005-clinicSettings.md), [ADR-0009](0009-clinicalRecords.md), [ADR-0010](0010-consultations.md).

## Referencias

[`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md).
