# Reporte de implementación: agenda (ADR-0013)

```text
Cambio                2026-12-19-alta (fase 7 del plan v1, la última)
Estado                COMPLETADA (recordatorios, horarios de atención y agenda en línea quedan en "Brechas")
Incluye               el cierre de consulta con control de ADR-0010, decisión 5
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0023_appointments.sql`: `tbl_appointments` (raíz con `cli_id`, FK `(cli_id, pet_id)`, veterinario, inicio y fin en UTC, tipo, estado, motivo, comentarios, motivo de cancelación, consulta de origen y registro de la atención; `CHECK` de tipo, estado, inicio < fin, cancelada ⇔ motivo, atendida ⇔ registro; nunca se borra) y `tbl_appointment_history`. `0024`: página Agenda (300) y permisos 300–306 (Administrador y Veterinario todos; Auxiliar todos menos atender) |
| Bloqueo | `CITA` en `LOCK_ORDER` entre `MASCOTA` y `REGISTRO_CLINICO`, como fija DEC-043 |
| Reglas puras | `appointmentsTerms.js`: transiciones (agendar, editar, reprogramar, confirmar, atender, inasistencia, cancelar), acciones permitidas (la inasistencia solo después del inicio), duración de 5 minutos a 8 horas, mismo día de la clínica, cruces de rangos, motivo de cancelación |
| `clinical/appointments` | `save_appointment` (agendar bloqueando mascota y veterinario; editar o reprogramar: si cambia hora o veterinario vuelve a agendada), `confirm_appointment`, `mark_no_show_appointment`, `cancel_appointment`, `attend_appointment` (crea la consulta abierta o, con `vaccination`, la vacunación, con el veterinario de la cita, y liga el registro), `get_appointments` (rango de hasta 62 días, filtros por veterinario, mascota y estado), `get_appointment` (con historial), `get_pet_upcoming_appointments` |
| Entre módulos | Atender y cerrar con control son de la agenda (dueña de la transacción); consulta y vacunación exponen `insertConsultation`, `closeLockedConsultation` e `insertVaccination`, que reciben el `tx`. `close_consultation` con `control` agenda el control en la misma transacción y exige además el permiso de agendar |
| Bitácora | Entidad `CITA` y operaciones `REPROGRAMAR`, `CONFIRMAR`, `ATENDER`, `INASISTENCIA`, `CANCELAR` |
| Pantallas | Agenda en el menú (Pacientes): calendario por mes, semana, día y lista en el celular, filtro por veterinario, canceladas ocultas salvo que se pidan; clic en un espacio libre agenda ahí; detalle con acciones e historial; atender abre el registro que resultó; próximas citas en la ficha de la mascota; al cerrar una consulta con próximo control, panel para elegir hora y veterinario ("Cerrar y agendar" o "Cerrar sin agendar") |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 34 suites, 223 tests |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 26 archivos, 88 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 24 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| La auxiliar agenda; repite con la misma clave | 201 y la misma cita |
| Otra cita de la misma veterinaria a las 10:15 / a las 10:30 / con otro veterinario a las 10:00 | 409 "ya tiene una cita de 10:00 a 10:30 con Toby" · 201 · 201 |
| 5 agendamientos simultáneos a la misma hora | 1 creado y 4 con 409 |
| En el pasado / cruzando la medianoche de la clínica / de 3 minutos | 400 con el mensaje de cada regla |
| Confirmar y reprogramar | Vuelve a agendada; historial CREATE, CONFIRM, RESCHEDULE |
| Inasistencia antes de la hora / cancelar con motivo corto / confirmar una cancelada | 409 · 400 · 409; el horario cancelado queda libre |
| La auxiliar atiende / la veterinaria atiende / atender otra vez | 403 · consulta abierta con la veterinaria de la cita y ligada · 409 |
| Atender con vacuna | Vacunación creada y ligada |
| Calendario por veterinaria y por estado; próximas de la mascota | Solo lo pedido |
| Cerrar con control otro día / en un horario ocupado | 400 · 409; la consulta sigue abierta (nada se guardó) |
| Cerrar con control libre | Consulta cerrada y cita CONTROL ligada a la consulta, en un paso |
| Agendar a una mascota fallecida | 400 |

## Desvíos y pendientes

- **Agendar y reprogramar bloquean también la MASCOTA** (además del veterinario y la cita): así la guarda de mascota fallecida (DOM-10) es confiable, como en los registros clínicos.
- **Editar sin cambiar hora ni veterinario no reprograma**: tipo, motivo o comentarios se editan conservando el estado (una confirmada sigue confirmada). Valor por defecto.
- **No se agenda en el pasado** (tolerancia de 5 minutos). Una atención sin cita se registra directo desde la ficha. Valor por defecto.
- **Atender decide el registro por lo que llega**: con datos de vacuna crea la vacunación; si no, una consulta, sea cual sea el tipo de la cita (una cita de vacuna puede terminar en consulta).
- **La auxiliar no atiende**: atender crea un registro clínico que firma el veterinario. Agenda, confirma, reprograma, cancela y marca inasistencias.
- **Cerrar con control es opcional**: si la consulta tiene próximo control, la pantalla propone agendarlo y deja cerrar sin agendar.
- Sin conciliación de DOM-06 ni prueba en el navegador.
