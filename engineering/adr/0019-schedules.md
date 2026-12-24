# ADR-0019: Horario de atención de la clínica y disponibilidad de cada veterinario

## Estado

`Propuesto` el 2026-12-24. Espera que Juan apruebe los valores de "Decisiones propuestas". Cambia la decisión 5 de [ADR-0013](0013-appointments.md) ("Sin horarios de atención configurables en la v1").

## Fecha

2026-12-24

## Contexto

Juan aprobó armar el plan de la fase 11 ("Sí, arma el plan", 2026-12-24). Hoy la agenda solo impide que un veterinario tenga dos citas a la vez: se puede agendar a las 3 a. m., un domingo o con un veterinario de vacaciones ([ADR-0013](0013-appointments.md), "Riesgos"). La recepción no ve qué horas están libres y tiene que adivinar.

**Fuera de este ADR:** turnos rotativos y nómina, agenda en línea para propietarios, salas o consultorios como recurso, carga automática de los festivos de Colombia (ver "Alternativas"), citas de varios veterinarios a la vez.

## Problema

1. Cómo declara la clínica cuándo atiende y cuándo cierra.
2. Cómo declara cada veterinario cuándo está disponible y cuándo no (vacaciones, permisos).
3. Qué hace la agenda con una cita fuera de ese horario: urgencias reales existen.
4. Cómo ve la recepción los huecos libres.

## Estado actual

**CONFIRMADO** en el código el 2026-12-24 (`main` en `109c6f7`):

- `tbl_clinics` no guarda horario; sí la zona horaria (`cli_timezone`).
- `appointments.service.js` valida que el veterinario esté activo y tenga tarjeta profesional (`assertVet`) y que no tenga otra cita que se cruce (`assertSlot`), bajo el bloqueo del veterinario (`USUARIO`) y de la `MASCOTA` (DOM-06). Duración de 5 minutos a 8 horas, 30 por defecto; inicio y fin en el mismo día de la clínica; no se agenda en el pasado (tolerancia de 5 minutos).
- Cerrar una consulta con próximo control agenda la cita en la misma transacción ([ADR-0010](0010-consultations.md)), con las mismas validaciones.
- El calendario del cliente (`EventCalendar`, `react-big-calendar`) muestra mes, semana, día y lista, sin marcar horas cerradas.

## Decisión

1. **Módulo nuevo `clinical/schedules`** (prefijo `/api/clinical/schedules/`, pantalla `client/src/views/clinical/schedules/`), rango de permisos 320–329, página 320 "Horarios" en el grupo Clínica. Reúne el horario de la clínica y la disponibilidad de los veterinarios porque los dos alimentan la misma validación de la agenda.

2. **Horario semanal de la clínica** (`tbl_clinic_hours`, prefijo `chr`, con `cli_id`): por día de la semana, uno o más tramos con hora de apertura y de cierre **en hora local de la clínica** (por ejemplo, lunes 8:00–12:00 y 14:00–18:00). Un día sin tramos es un día cerrado. Los tramos de un mismo día no se cruzan.

3. **Cierres puntuales de la clínica** (`tbl_clinic_closures`, prefijo `ccl`): una fecha, día completo o un tramo de horas, con un motivo corto (festivo, inventario, capacitación). La clínica carga los festivos que no atiende; no se cargan solos.

4. **Disponibilidad de cada veterinario:**
   - **Horario semanal propio** (`tbl_vet_hours`, prefijo `vhr`, con `cli_id` y el veterinario): misma forma que el de la clínica. **Un veterinario sin horario propio atiende en el horario de la clínica.** Con horario propio, solo dentro de él y dentro del de la clínica.
   - **Ausencias** (`tbl_vet_absences`, prefijo `vab`): desde y hasta (fecha y hora) con un motivo corto (vacaciones, permiso, capacitación). La pantalla pide no escribir detalles médicos.

5. **La agenda valida contra el horario** al agendar, reprogramar y cerrar una consulta con control: la cita completa (inicio y fin) cabe en un tramo abierto del día para ese veterinario, fuera de cierres y ausencias. Si no cabe, **409** con el motivo ("La clínica cierra a las 18:00", "El Dr. … está de vacaciones hasta el 3 de enero").

6. **Fuera de horario con permiso y marca:** quien tiene `clinical.appointments.outsideHours` (Administrador y Veterinario) puede agendar fuera de horario marcando la casilla "Fuera de horario (urgencia)". La cita guarda `apt_outside_hours = 1` y el historial de la cita lo registra. El Auxiliar no tiene el permiso. Lo que nunca se salta: el cruce con otra cita del veterinario (DOM-06).

7. **Una clínica sin horario cargado funciona como hoy**, sin restricciones, para no romper a las clínicas que ya usan la agenda. La pantalla de la agenda le muestra al Administrador un aviso para cargarlo.

8. **Las citas que ya existen no se tocan** cuando cambia un horario o se crea una ausencia: la pantalla de horarios avisa cuántas citas activas quedan fuera ("3 citas del Dr. … caen en su ausencia") y las lista para reprogramarlas a mano.

9. **Huecos libres:** endpoint `list_free_slots` (veterinario, fecha, duración) que devuelve las horas de inicio posibles en pasos de **15 minutos**, ya descontando citas, cierres y ausencias. El diálogo de nueva cita los ofrece como sugerencias y el calendario sombrea las horas cerradas y las ausencias.

10. **Zona horaria:** los tramos se guardan como hora local (`TIME`) porque son un patrón semanal; la validación convierte el inicio y el fin de la cita (UTC) a la zona de la clínica con las utilidades de fecha que ya existen. Colombia no cambia de hora; si una clínica de otra zona lo hiciera, el tramo sigue siendo "8:00 local".

11. **Varias clínicas** ([ADR-0015](0015-multiClinic.md)): las cuatro tablas llevan `cli_id NOT NULL`, entran en `CLINIC_SCOPED_MODELS` y sus índices empiezan por `cli_id`; la FK al veterinario se valida contra la clínica de la sesión. La suite de aislamiento cubre los endpoints nuevos.

### Decisiones propuestas

| # | Pregunta | Valor por defecto | Decisión |
| --- | --- | --- | --- |
| 1 | Horario de la clínica | Semanal, varios tramos por día, en hora local | 2 |
| 2 | Festivos y cierres | La clínica los carga a mano como cierres puntuales | 3 |
| 3 | Veterinario sin horario propio | Atiende en el horario de la clínica | 4 |
| 4 | Ausencias | Desde y hasta con motivo corto, sin detalles médicos | 4 |
| 5 | Cita fuera de horario | Se rechaza, salvo Administrador o Veterinario con la casilla "Fuera de horario (urgencia)" | 5, 6 |
| 6 | Clínica sin horario | Sin restricciones, como hoy, con aviso | 7 |
| 7 | Citas existentes | No se mueven; se listan las que quedan fuera | 8 |
| 8 | Sugerencia de horas | Pasos de 15 minutos | 9 |
| 9 | Quién edita | Horario de la clínica: Administrador. Horario y ausencias de un veterinario: Administrador y el propio veterinario | — |

## Justificación

- Validar en el servidor, bajo el mismo bloqueo del veterinario que ya protege los cruces, cierra las citas a horas imposibles sin otra concurrencia que cuidar.
- La excepción con permiso y marca deja pasar la urgencia real y deja evidencia.
- Empezar sin restricciones para quien no carga el horario evita una migración que rompa agendas en uso.

## Alternativas consideradas

### Franjas fijas (slots) creadas de antemano

Una fila por hueco (por ejemplo, cada 30 minutos) facilita la unicidad con un `UNIQUE`, pero obliga a generar huecos a futuro y no admite citas de duración distinta. ADR-0013 ya la descartó.

### Festivos de Colombia calculados solos

Los festivos se calculan con reglas fijas (Ley 51 de 1983 y la fecha de Pascua). Ahorra trabajo a la clínica, pero no todas cierran en festivos y otras clínicas pueden estar en otro país. Se puede sumar después como botón "Cargar los festivos del año" que crea los cierres.

### Solo advertir, sin bloquear

Más flexible, pero la recepción termina agendando fuera de horario sin darse cuenta. La marca con permiso da la flexibilidad a quien decide.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinic_hours }o--|| tbl_clinics : "cli_id"
  tbl_clinic_closures }o--|| tbl_clinics : "cli_id"
  tbl_vet_hours }o--|| tbl_users : "use_id_vet"
  tbl_vet_absences }o--|| tbl_users : "use_id_vet"
```

`tbl_appointments` gana `apt_outside_hours tinyint(1) NOT NULL DEFAULT 0`.

## Reglas de negocio

- Una cita activa sin la marca "fuera de horario" cabe completa en un tramo abierto de la clínica y del veterinario, fuera de cierres y ausencias, cuando la clínica tiene horario (DOM-29, nueva). Las citas creadas antes del horario quedan como estaban.
- Los tramos de un mismo día, de la clínica o de un veterinario, no se cruzan y abren antes de cerrar.
- Una ausencia termina después de empezar y dura como máximo 365 días.

## Seguridad

Las ausencias guardan solo un motivo corto; la pantalla lo advierte para no guardar información de salud del personal. Las ve quien ve la agenda.

## Autorización

Rango 320–329, más un permiso nuevo en el rango de la agenda (300–309).

| Permiso | Administrador | Veterinario | Auxiliar |
| --- | --- | --- | --- |
| `clinical.schedules.view` (ver horarios, cierres y ausencias) | Sí | Sí | Sí |
| `clinical.schedules.editClinic` (horario y cierres de la clínica) | Sí | No | No |
| `clinical.schedules.editVet` (horario y ausencias de cualquier veterinario) | Sí | No | No |
| `clinical.schedules.editOwn` (su propio horario y sus ausencias) | — | Sí | — |
| `clinical.appointments.outsideHours` (agendar fuera de horario con marca) | Sí | Sí | No |

## Auditoría

Bitácora técnica de cada cambio de horario, cierre o ausencia; en la cita, la marca "fuera de horario" entra en su historial con quien la puso.

## Validaciones

Horas en pasos de 5 minutos; apertura antes del cierre; hasta 4 tramos por día; cierre en fecha de hoy o futura; motivo de 3 a 120 caracteres.

## Integridad de datos

`CHECK` de día de la semana (1–7, lunes = 1) y de apertura antes del cierre; `CHECK` de ausencia con fin después del inicio; FK compuestas con `cli_id`. El no-cruce de tramos lo valida el service bajo bloqueo, como el de las citas.

## Transacciones

Guardar el horario semanal de la clínica reemplaza todos sus tramos en una transacción con el bloqueo `CLINICA`. Guardar el horario o una ausencia de un veterinario bloquea a ese veterinario (`USUARIO`), el mismo bloqueo que toma agendar: así una cita y una ausencia del mismo veterinario no se cruzan.

## Concurrencia

Agendar y crear una ausencia del mismo veterinario se serializan por el bloqueo `USUARIO`. Cambiar el horario de la clínica mientras se agenda no se serializa (agendar no bloquea la `CLINICA`): una cita aceptada en ese instante queda como una cita existente fuera de horario y aparece en el aviso de la decisión 8.

## Fuente de verdad

El horario es una regla para citas nuevas; la cita guardada es la verdad de lo agendado.

## Inmutabilidad

No aplica: horarios, cierres y ausencias se editan y se borran (borrado lógico) con bitácora.

## Consecuencias

### Positivas

- No más citas a horas imposibles; la recepción ve los huecos libres.
- Las vacaciones de un veterinario se ven en la agenda.

### Negativas

- La clínica tiene que cargar su horario y sus festivos.
- Una regla más en agendar, reprogramar y cerrar con control.

## Riesgos

- Un horario mal cargado bloquea la agenda: se mitiga con el aviso de citas fuera y la excepción con permiso.

## Impacto técnico

### Frontend

Pantalla Horarios (semana de la clínica, cierres, horario y ausencias por veterinario); sombreado en el calendario; huecos sugeridos y casilla "Fuera de horario" en el diálogo de la cita; marca visible en la cita.

### Backend

Módulo `clinical/schedules` y una función `assertWithinSchedule(tx, { vetId, start, end, outsideHours }, ctx)` que usan `appointments.service.js` y el cierre de la consulta.

### Base de datos

Cuatro tablas nuevas; `apt_outside_hours` en `tbl_appointments`; permisos 307 y 320–329.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Horario | No existe | Horario semanal, cierres, disponibilidad y ausencias | Todo |
| Agenda | Solo cruces | Cruces + horario + huecos libres | Validación y sugerencias |

## Brechas identificadas

Festivos automáticos; consultorios como recurso; agenda en línea.

## Plan de implementación

Fase 11, bloque B, en [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |

## ADR relacionados

[ADR-0013](0013-appointments.md) (cambia su decisión 5), [ADR-0010](0010-consultations.md) (cierre con control), [ADR-0005](0005-clinicSettings.md) (zona horaria), [ADR-0015](0015-multiClinic.md), [ADR-0018](0018-reminders.md) (la ventana de envío es aparte del horario de atención).

## Referencias

[ADR-0004](0004-integridad-transaccional.md) (bloqueos); DOM-06.
