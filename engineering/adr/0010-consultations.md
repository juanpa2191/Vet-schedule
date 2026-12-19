# ADR-0010: Consulta

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19, con el cierre con cita desde la agenda (ver "Cambios").

## Fecha

2026-12-19

## Contexto

La consulta es el registro clínico principal y fija el patrón de los demás tipos. El alcance aprobado la describe con motivo, anamnesis, signos vitales con peso, examen por sistemas, diagnósticos, planes y fecha de próximo control, y pide que al cerrar una consulta con próximo control quede agendada la cita.

## Problema

Qué campos lleva, cuáles son obligatorios para cerrar, cómo se guarda el examen por sistemas, y cómo el cierre crea la cita sin dejar datos a medias.

## Estado actual

No existe. Depende de [ADR-0009](0009-clinicalRecords.md).

## Decisión

1. **Módulo `clinical/consultations`**, subtipo `CONSULTATION`. Tabla `tbl_consultations` (prefijo `con`), clave `clr_id`.
2. **Campos:** motivo, anamnesis, peso (`DECIMAL(7,3)` kg; *ajuste al implementar: `(6,3)` no llega a los 2000 kg de la regla*), temperatura (`DECIMAL(4,1)` °C), frecuencia cardiaca y respiratoria (`SMALLINT`), tiempo de llenado capilar (`DECIMAL(3,1)` s), mucosas, condición corporal (`TINYINT`, escala 1 a 9), hidratación (porcentaje de deshidratación estimado, `TINYINT` 0–15), diagnóstico presuntivo, diagnóstico final, plan diagnóstico, plan terapéutico y fecha de próximo control. Nunca `FLOAT` ([`DATABASE_STANDARD`](../standards/DATABASE_STANDARD.md), regla 12).
3. **Examen por sistemas** en `tbl_consultation_exams` (prefijo `cex`): una fila por sistema (`ATTITUDE`, `LYMPH_NODES`, `CARDIOVASCULAR`, `RESPIRATORY`, `DIGESTIVE`, `URINARY`, `REPRODUCTIVE`, `MUSCULOSKELETAL`, `NERVOUS`, `SKIN`, `EYES`, `EARS`), con estado (`NORMAL`, `ABNORMAL`, `NOT_EVALUATED`) y observación; `UNIQUE (clr_id, cex_system)`. Se guarda junto con la consulta, como lista editable.
4. **Para cerrar** se exige: motivo, peso y al menos un diagnóstico (presuntivo o final). Las guardas viven en `consultationsTerms.js`.
5. **Cerrar con próximo control agenda la cita (operación de nivel 4):** si la consulta trae fecha de próximo control, el diálogo de cierre pide hora y veterinario, y en la **misma transacción** se cierra la consulta y se crea la cita (`PROGRAMADA`, tipo `CONTROL`) con `clr_id_origin` apuntando a la consulta ([ADR-0013](0013-appointments.md)). Si la cita no se puede crear (cruce de horario), nada se guarda y la respuesta lo dice.
6. **Atender una cita** desde la agenda abre una consulta nueva ya ligada a la cita ([ADR-0013](0013-appointments.md)).
7. **Curva de peso:** consulta de lectura sobre las consultas cerradas de la mascota (`get_pet_weight_history`), sin columnas derivadas.

## Justificación

- El examen por sistemas en filas permite sumar o quitar sistemas sin migraciones de columnas, y marcar "no evaluado" de forma explícita.
- Crear la cita dentro del cierre evita el control olvidado, que es la razón de ser de la agenda en la v1.

## Alternativas consideradas

### Examen por sistemas como doce pares de columnas

Menos JOIN, pero una tabla ancha que cambia cada vez que se agrega un sistema.

### Crear la cita en un paso aparte después del cierre

Más simple, pero si el segundo paso falla o se olvida, el control se pierde.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinical_records ||--o| tbl_consultations : "clr_id"
  tbl_consultations ||--o{ tbl_consultation_exams : "clr_id"
  tbl_consultations ||--o{ tbl_appointments : "clr_id_origin"
```

## Reglas de negocio

- Signos vitales en rangos físicamente posibles (peso > 0 y < 2000 kg; temperatura entre 25 y 45 °C; FC entre 10 y 400; FR entre 2 y 200), validados en el servidor; fuera de rango se rechaza.
- La fecha de próximo control es posterior a la fecha de atención.

## Seguridad

Alcance de clínica.

## Autorización

Rango 230–239: `clinical.consultations.view`, `create`, `edit` (abierta), `close`, `correct`.

## Auditoría

Funcional ([ADR-0009](0009-clinicalRecords.md), decisión 4).

## Validaciones

Las de arriba, más textos con tope de longitud (motivo 500, anamnesis y planes 5.000).

## Integridad de datos

FK a la base; `UNIQUE` por sistema; `CHECK` de rangos y de los valores de sistema y estado.

## Transacciones

Cerrar con próximo control bloquea `REGISTRO_CLINICO` y el `USUARIO` veterinario de la cita (para validar el cruce de horario), en el orden de `LOCK_ORDER`.

## Concurrencia

Dos cierres simultáneos: el segundo encuentra el registro ya cerrado y, con la misma clave, devuelve el mismo resultado (idempotencia por precondición).

## Fuente de verdad

La consulta guarda la fecha de próximo control; la cita creada es la que se gestiona en la agenda.

## Inmutabilidad

La de [ADR-0009](0009-clinicalRecords.md).

## Consecuencias

### Positivas

- Patrón completo que copian los demás tipos.
- Controles agendados al cerrar.

### Negativas

- El cierre es una operación entre módulos, con más pruebas (fallo parcial, cruce de horario).

## Riesgos

- Formulario largo en el celular: se diseña por secciones plegables, móvil primero ([DEC-040](../decisiones/DEC-040-movil-primero.md)).

## Impacto técnico

### Frontend

Formulario de consulta por secciones (motivo y anamnesis, signos vitales, examen por sistemas, diagnóstico y planes); diálogo de cierre con próximo control; curva de peso en la ficha de la mascota.

### Backend

Módulo `clinical/consultations` y la operación de cierre con cita.

### Base de datos

`tbl_consultations`, `tbl_consultation_exams`.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Consulta | No existe | Subtipo con examen por sistemas y cierre con cita | Todo |

## Brechas identificadas

Plantillas de texto por motivo frecuente; dictado o asistente con IA (fuera de la v1).

## Plan de implementación

Fase 5 de [`docs/plan-v1.md`](../../docs/plan-v1.md); el cierre con cita, en la fase 7, cuando exista la agenda.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: crear, editar abierta, cerrar, corregir, examen por sistemas y curva de peso | [`0010-consultations/2026-12-19-alta/`](0010-consultations/2026-12-19-alta/01-implementacion.md) | Terminado sin el cierre con cita (fase 7); verificado en vivo por la API, sin prueba en navegador |
| 2026-12-19 | Cerrar con próximo control agenda la cita en la misma transacción (decisión 5) | [`0013-appointments/2026-12-19-alta/`](0013-appointments/2026-12-19-alta/01-implementacion.md) | Terminado; verificado en vivo por la API |

## ADR relacionados

[ADR-0009](0009-clinicalRecords.md), [ADR-0012](0012-prescriptions.md), [ADR-0013](0013-appointments.md).

## Referencias

[`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md).
