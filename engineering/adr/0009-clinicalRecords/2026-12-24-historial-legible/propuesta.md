# Propuesta de cambio: historial de cambios legible en la historia clínica

> Fase 11, bloque A ([`docs/plan-v1.md`](../../../../docs/plan-v1.md)). Estado: **Propuesta**, espera la aprobación de Juan (2026-12-24). Sale de la deuda registrada el 2026-12-22 en [`TECHNICAL_DEBT`](../../../debt/TECHNICAL_DEBT.md) ("El historial de un registro clínico muestra ids y fechas técnicas").

| | |
| --- | --- |
| **Problema** | El veterinario lee códigos internos en "qué cambió": "Mascota: — → 01a29f93-…", "Veterinario responsable: — → 01a29f93-…", "Fecha de atención: — → 2026-12-22T21:06:39.075Z" |
| **Comportamiento actual** | `getClinicalRecord` devuelve los cambios de la bitácora tal como se guardaron (ids UUID y fechas ISO en UTC); el cliente (`clinicalRecordTerms.js`, `changeValue`) solo traduce estados, tipos y el examen |
| **Comportamiento deseado** | Cada cambio se lee con nombres y fechas de la clínica: "Mascota: — → Luna (HC 0042)", "Veterinario responsable: — → Dra. Ana Gómez", "Fecha de atención: — → 22 dic 2026 16:06", "Vacuna del catálogo: Rabia → Triple felina", "Lote del inventario: — → L-2231 (vence 05/2027)" |
| **Clasificación** | Cambio en un módulo existente (`clinical/clinicalRecords`), sin BD |
| **Módulos afectados** | `clinical/clinicalRecords` (servidor y cliente); de paso, los términos de consulta, vacunación y fórmula |
| **Archivos afectados** | `server/src/modules/clinical/clinicalRecords/clinicalRecords.service.js`, un archivo nuevo `server/src/common/services/auditDisplay.service.js`, `client/src/views/clinical/clinicalRecords/clinicalRecordTerms.js`, `ClinicalRecordDialog.jsx` y sus tests |

## Preguntas al pedido

- **¿Es real?** Sí: se vio en el recorrido e2e del 2026-12-22 y está en la deuda.
- **¿Ya existe algo?** El historial ya trae el nombre de quien hizo cada cambio (`createdByName`); falta traducir los valores.
- **¿Más simple?** Resolver en el cliente obligaría a pedir mascotas, usuarios, vacunas y lotes aparte; el servidor ya tiene los datos y el alcance de clínica.
- **¿Choca con una regla?** No. La bitácora no se toca: sigue guardando ids y fechas técnicas como evidencia ([ADR-0002](../../0002-auditoria-trazabilidad.md)).

## Decisión propuesta

1. **La bitácora no cambia.** Se sigue guardando el id y la fecha ISO: es la evidencia técnica y no depende de que un nombre cambie.
2. **El servidor traduce al leer.** `getClinicalRecord` pasa los cambios por una función compartida, `describeChanges(changes, ctx)`, que:
   - reconoce los campos de referencia (`pet_id`, `use_id_vet`, `vcn_id`, `plt_id`, `clr_id_consultation`) y los busca **en una consulta por tipo** para todo el historial, dentro de la clínica de la sesión;
   - marca los campos de fecha y de fecha y hora (`clr_attended_at`, `vac_next_dose_date`, `vac_lot_expiry`, `con_next_control_date`) con su tipo;
   - devuelve, junto al valor guardado, un texto legible: `{ field, oldValue, newValue, oldText, newText, kind }`.
3. **Se muestra el nombre de hoy:** si la mascota cambió de nombre después, el historial muestra el nombre actual. Una referencia que ya no existe o es de otra clínica se muestra como "(no disponible)", nunca el id.
4. **El cliente formatea las fechas** con las utilidades que ya existen (`fDateTime` para fecha y hora, `fDateOnly` para fecha sola, [DEC-009](../../../decisiones/DEC-009-zona-horaria-utc.md)) según `kind`, y usa `oldText`/`newText` cuando vienen.
5. **Se registra en [`REUSE_CATALOG`](../../../REUSE_CATALOG.md)** para usarla en el próximo historial que muestre la bitácora (productos, ventas).

## Impacto

| Área | Impacto (o "no aplica") |
| --- | --- |
| Base de datos | No aplica |
| API | `get_clinical_record` agrega `oldText`, `newText` y `kind` a cada cambio; los campos actuales siguen |
| Backend | Función nueva compartida y su uso en el detalle del registro |
| Frontend | `changeValue` usa el texto del servidor y formatea fechas |
| Permisos | No aplica: lo ve quien ya ve el registro |
| Transacciones y bloqueos | No aplica: solo lectura |
| Idempotencia | No aplica |
| Auditoría | No cambia |
| Invariantes | Ninguna nueva |
| Tests | Unitarios de `describeChanges` (referencia de otra clínica, borrada, fecha, valor vacío) y del cliente; el e2e verifica que el historial muestra el nombre de la mascota y no un UUID |

## Alternativas

| Alternativa | A favor | En contra |
| --- | --- | --- |
| Guardar el nombre en la bitácora al escribir | Muestra el nombre que tenía en ese momento | Cambia la bitácora genérica de la plantilla y guarda datos personales duplicados |
| Traducir en el cliente | Sin cambio en el servidor | Varias peticiones extra por registro y riesgo de pedir datos fuera del alcance |
| **Traducir en el servidor al leer** (recomendada) | Una sola respuesta, alcance de clínica, bitácora intacta | Muestra el nombre actual, no el de entonces |

## Riesgos

Bajo. Un campo de referencia nuevo que nadie agregue a la lista sigue mostrándose como hoy (el id); el test de la función lista los campos conocidos para notarlo.

## Documentación a actualizar

ADR-0009 ("Cambios"), `REUSE_CATALOG`, `TECHNICAL_DEBT` (cerrar la fila), `PROJECT_STATE`.

## Desglose en tareas

| # | Ficha | Capa |
| --- | --- | --- |
| 11.1 | `common/services/auditDisplay.service.js` con `describeChanges` y sus tests | Servidor |
| 11.2 | Usarla en `getClinicalRecord`; test del service | Servidor |
| 11.3 | `changeValue` con texto del servidor y `fDateTime` / `fDateOnly` según el tipo; test | Cliente |
| 11.4 | Prueba e2e del historial legible; cerrar la deuda; `REUSE_CATALOG` | Tests + docs |

## Requiere aprobación explícita

Sí, por ser parte de la fase 11 que Juan aprueba completa; por sí solo sería un cambio chico y local.
