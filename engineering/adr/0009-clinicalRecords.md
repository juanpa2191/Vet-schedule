# ADR-0009: Historia clínica: registro base, ciclo de vida y correcciones

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19 (ver "Cambios"); cerrar y corregir se exponen con cada subtipo.

## Fecha

2026-12-19

## Contexto

La historia clínica de la mascota es una serie de registros de distintos tipos: en la v1, consulta, vacunación y fórmula médica; después, cirugía, laboratorio, desparasitación y otros. El alcance aprobado fija dos reglas: **la historia clínica no se borra**, y **una corrección deja rastro** de quién la hizo, cuándo, qué cambió y por qué. También propone una tabla base común con una tabla propia por tipo (herencia TPT).

## Problema

1. Cómo se modelan tipos distintos que comparten fecha, mascota y veterinario, de forma que sumar un tipo nuevo no toque los existentes.
2. Desde cuándo un registro deja de editarse libremente, y cómo se corrige uno ya cerrado.
3. Qué se hace con un registro hecho por error (mascota equivocada, duplicado) si no se puede borrar.

## Estado actual

No existe. **CONFIRMADO** en la plantilla: bitácora funcional por campo con valor anterior y nuevo, agrupada por operación (`tbl_audit_log`, [DEC-007](../decisiones/DEC-007-bitacora-funcional.md)); patrón de máquina de estados documentado ([`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md), [`STATE_MACHINE`](../patterns/STATE_MACHINE.md)).

## Decisión

1. **Tabla base `tbl_clinical_records`** (prefijo `clr`), raíz con `cli_id`: `pet_id`, `clr_type` (`CONSULTATION`, `VACCINATION`, `PRESCRIPTION`), `clr_state`, `clr_attended_at` (UTC), `use_id_vet` (veterinario responsable), `clr_closed_at` / `clr_closed_by`, `clr_voided_at` / `clr_voided_by` / `clr_void_reason`. **Una tabla por tipo** con la misma clave primaria, que es FK a la base (`tbl_consultations`, `tbl_vaccinations`, `tbl_prescriptions`). Un tipo nuevo es una tabla nueva y un valor más en el `CHECK` de `clr_type`.
2. **Ciclo de vida (nivel 3):**

   | Estado | Significado | Qué admite |
   | --- | --- | --- |
   | `OPEN` | En elaboración | Editar libremente |
   | `CLOSED` | Firmado por el veterinario responsable | Solo corregir con motivo |
   | `VOIDED` | Anulado (hecho por error) | Nada; se consulta con su motivo |

   | Acción | Desde | Hacia | Permiso | Guardas (bajo bloqueo) |
   | --- | --- | --- | --- | --- |
   | `close_<tipo>` | `OPEN` | `CLOSED` | `clinical.<tipo>.close` | Quien cierra es el veterinario responsable y tiene tarjeta profesional; los campos obligatorios del tipo están completos |
   | `correct_<tipo>` | `CLOSED` | `CLOSED` | `clinical.<tipo>.correct` | Quien corrige es el veterinario responsable (o un administrador con el permiso); motivo obligatorio; algo cambió |
   | `void_clinical_record` | `OPEN`, `CLOSED` | `VOIDED` | `clinical.clinicalRecords.void` | Motivo obligatorio |

   `VOIDED` es terminal. Guardar y cerrar en un paso es posible cuando quien guarda es el veterinario responsable.
3. **Historial obligatorio** en `tbl_clinical_record_history` (prefijo `crh`): registro, acción (`CREATE`, `CLOSE`, `CORRECT`, `VOID`), estado anterior y nuevo, motivo, el `aud_operation_id` de la operación, autor, fecha y columnas de idempotencia. Se escribe en la misma transacción.
4. **Qué cambió** se guarda en la bitácora funcional de la plantilla (campo, valor anterior y nuevo), con el mismo identificador de operación que la fila del historial. Así una corrección responde quién, cuándo, qué y por qué sin una tabla `CambioRegistro` aparte. Todos los registros clínicos, abiertos o cerrados, se auditan a nivel funcional.
5. **Nada se borra:** no hay `delete_` ni `change_status_` para registros clínicos. `sta_id` queda en activo siempre (lo exige el estándar de BD); el error se maneja con la anulación.
6. **Entidad de bloqueo `REGISTRO_CLINICO`**; crear un registro bloquea además la `MASCOTA` para validar bajo bloqueo que no esté fallecida.
7. **Sin cierre automático en la v1:** la plantilla no tiene tareas programadas. El inicio muestra al veterinario sus registros abiertos.

## Justificación

- El cierre separa "lo estoy escribiendo" de "esto es la historia": antes del cierre editar no exige motivo; después, cada cambio queda explicado.
- Reutilizar la bitácora de la plantilla da el "qué cambió" con valores anteriores, agrupado por operación, sin inventar un segundo mecanismo.
- La anulación cumple "no se borra" y deja ver por qué un registro no cuenta.
- Tabla por tipo: cada tipo tiene columnas y validaciones propias, y la historia completa de la mascota se lista desde la base.

## Alternativas consideradas

### Tabla `CambioRegistro` con antes y después en JSON (la del documento de alcance)

Funciona, pero duplica la bitácora que la plantilla ya tiene y obliga a mantener dos formatos de auditoría.

### Una sola tabla con todas las columnas de todos los tipos

Simple de consultar, pero llena de columnas vacías y cada tipo nuevo la altera.

### Editar sin estados, con bitácora de todo

Más simple, pero no distingue el borrador del registro firmado y no da un momento en que la fórmula quede fija para imprimir.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_pets ||--o{ tbl_clinical_records : "pet_id"
  tbl_users ||--o{ tbl_clinical_records : "use_id_vet"
  tbl_clinical_records ||--o| tbl_consultations : "clr_id"
  tbl_clinical_records ||--o| tbl_vaccinations : "clr_id"
  tbl_clinical_records ||--o| tbl_prescriptions : "clr_id"
  tbl_clinical_records ||--|{ tbl_clinical_record_history : "clr_id"
```

```mermaid
stateDiagram-v2
  [*] --> OPEN
  OPEN --> CLOSED: close
  CLOSED --> CLOSED: correct (con motivo)
  OPEN --> VOIDED: void (con motivo)
  CLOSED --> VOIDED: void (con motivo)
```

## Reglas de negocio

- DOM-02: un registro cerrado solo cambia con una corrección que tiene motivo.
- DOM-03: ningún registro clínico se borra.
- DOM-05: `CLOSED` ⇔ `clr_closed_at` y `clr_closed_by` no nulos; `VOIDED` ⇔ `clr_voided_at`, `clr_voided_by` y motivo no nulos.
- DOM-08: cada registro base tiene exactamente un registro de su tipo.
- DOM-09: quien cierra es el veterinario responsable y tiene tarjeta profesional.
- `clr_attended_at` no puede ser futura ni anterior al nacimiento de la mascota.

## Seguridad

Alcance de clínica; un registro de otra clínica responde 404.

## Autorización

Permisos por tipo (consulta, vacunación, fórmula) más `clinical.clinicalRecords.view` (historia completa) y `clinical.clinicalRecords.void`. Rango 220–229 para los de la base ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)).

## Auditoría

Funcional para toda escritura; historial de estados obligatorio.

## Validaciones

Motivo de corrección y de anulación: entre 10 y 500 caracteres.

## Integridad de datos

`CHECK` de tipo y estado; `CHECK` de las implicaciones de DOM-05; FK del subtipo a la base; conciliación que reporta registros base sin subtipo o con un subtipo distinto a su `clr_type`.

## Transacciones

Toda acción bloquea primero `REGISTRO_CLINICO` ([ADR-0004](0004-integridad-transaccional.md)). Crear y cerrar son idempotentes por clave.

## Concurrencia

Dos correcciones simultáneas del mismo registro se serializan por el bloqueo; la segunda ve los valores de la primera y su bitácora registra lo que ella cambió.

## Fuente de verdad

El estado y los valores vigentes están en la base y su subtipo; la historia de cambios, en el historial y la bitácora.

## Inmutabilidad

Cerrado = firmado. Después del cierre solo se corrige con motivo; tipo, mascota y fecha de atención no se corrigen (un error ahí se anula y se registra de nuevo).

## Consecuencias

### Positivas

- Historia clínica que no se borra y explica cada cambio.
- Tipos nuevos sin tocar los existentes.

### Negativas

- Cada tipo implementa sus acciones de cerrar y corregir: más endpoints.
- Leer un registro necesita un JOIN a su subtipo.

## Riesgos

- Registros que quedan abiertos días: se listan en el inicio; el cierre automático queda para cuando haya tareas programadas.
- **Pendiente de validación legal:** el tiempo de conservación de la historia clínica y si la firma por cierre en la app es suficiente.

## Impacto técnico

### Frontend

Línea de tiempo de la historia de la mascota; botones según `allowedActions`; diálogo de motivo para corregir y anular; vista de los cambios de un registro.

### Backend

Módulo `clinical/clinicalRecords` (listado de la historia, anulación, historial) y reglas de transición puras en `clinicalRecordsTerms.js`, que usan los tres tipos.

### Base de datos

`tbl_clinical_records`, `tbl_clinical_record_history`.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Historia clínica | No existe | Base + subtipos con ciclo de vida | Todo |
| Auditoría | Bitácora genérica | Bitácora + historial con motivo | Historial |

## Brechas identificadas

Cierre automático; firma electrónica con valor legal (por ahora, el cierre por el veterinario autenticado).

## Plan de implementación

Fase 4 de [`docs/plan-v1.md`](../../docs/plan-v1.md), antes que cualquier tipo de registro.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: registro base, historial, anulación, historia de la mascota y registros abiertos | [`0009-clinicalRecords/2026-12-19-alta/`](0009-clinicalRecords/2026-12-19-alta/01-implementacion.md) | Terminado (verificado en vivo por la API; sin prueba en navegador) |
| 2026-12-24 | Historial de cambios legible: nombres y fechas en vez de ids (fase 11, bloque A) | [`0009-clinicalRecords/2026-12-24-historial-legible/`](0009-clinicalRecords/2026-12-24-historial-legible/propuesta.md) | Aceptado el 2026-12-25; en curso |

## ADR relacionados

[ADR-0002](0002-auditoria-trazabilidad.md), [ADR-0004](0004-integridad-transaccional.md), [ADR-0010](0010-consultations.md), [ADR-0011](0011-vaccinations.md), [ADR-0012](0012-prescriptions.md).

## Referencias

[`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md), [`STATE_MACHINE`](../patterns/STATE_MACHINE.md).
