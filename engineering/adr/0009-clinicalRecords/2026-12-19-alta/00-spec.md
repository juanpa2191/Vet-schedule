# Spec de workflow: registro clínico base (ADR-0009)

> Con [`WORKFLOW_TEMPLATE`](../../../templates/WORKFLOW_TEMPLATE.md). Aprobada con el ADR (Juan, 2026-12-19: implementar los ADR del plan v1).

## Estados

| Estado | Significado | Inicial / terminal | Qué escrituras admite |
| --- | --- | --- | --- |
| `OPEN` | En elaboración | Inicial | `edit` (solo el responsable), `close`, `void` |
| `CLOSED` | Firmado por el veterinario responsable | — | `correct` (solo el responsable, con motivo), `void` |
| `VOIDED` | Anulado por error | Terminal | Ninguna |

## Transiciones permitidas

| Acción | Desde | Hacia | Permiso | Guardas (bajo bloqueo) | Motivo |
| --- | --- | --- | --- | --- | --- |
| `create` | — | `OPEN` | El de crear del subtipo | Mascota de la clínica y activa; atención no futura, no antes del nacimiento ni después del fallecimiento (DOM-10); veterinario activo de la clínica | No |
| `close` | `OPEN` | `CLOSED` | `clinical.<tipo>.close` (con su ADR) | Responsable y con tarjeta profesional (DOM-09); campos obligatorios del subtipo | No |
| `correct` | `CLOSED` | `CLOSED` | `clinical.<tipo>.correct` (con su ADR) | Responsable; algo cambió | 10–500 caracteres |
| `void` | `OPEN`, `CLOSED` | `VOIDED` | `clinical.clinicalRecords.void` | — | 10–500 caracteres |

## Transiciones prohibidas

| Desde → hacia | Por qué |
| --- | --- |
| `CLOSED` → `OPEN` | Reabrir borraría la firma: se corrige con motivo |
| `VOIDED` → cualquiera | La anulación es la forma de "borrar" sin borrar (DOM-03) |

## Efectos de cada transición

Todo en la misma transacción: estado del registro, fila en `tbl_clinical_record_history` con estados, motivo y `crh_operation_id`, y la bitácora funcional (`REGISTRO_CLINICO`) con el mismo id de operación y los campos que cambiaron (en una corrección, los del subtipo). No hay efectos después del commit.

## Transacción y bloqueos

Crear: el subtipo bloquea `MASCOTA` (y lo suyo). Cerrar, corregir y anular: `REGISTRO_CLINICO` primero. Orden de `LOCK_ORDER`: `CLINICA → PROPIETARIO → MASCOTA → REGISTRO_CLINICO → …`.

## Idempotencia

Crear: clave en `tbl_clinical_records`. Cerrar, corregir y anular: clave en el historial; además, repetir una transición ya aplicada falla por su precondición de estado (409).

## Concurrencia

Dos anulaciones a la vez: la segunda ve `VOIDED` bajo el bloqueo y recibe 409. Dos correcciones: se serializan; la segunda registra solo lo que ella cambió.

## Invariantes

DOM-02, DOM-03 (`CHECK` de `sta_id = 1` y columnas de eliminación vacías), DOM-05 (`CHECK`), DOM-08 (`UNIQUE (clr_id, clr_type)` para la FK de cada subtipo), DOM-09 (guarda), DOM-10 (guarda al crear).

## Funciones para los subtipos

`createClinicalRecord(tx, …)`, `findLockedRecord(tx, …)`, `transitionClinicalRecord(tx, record, close | correct | void, ctx, { reason, changes })`, en `clinical/clinicalRecords/clinicalRecords.service.js` ([`CROSS_MODULE_OPERATION`](../../../patterns/CROSS_MODULE_OPERATION.md), regla 2). Las reglas puras están en `clinicalRecordsTerms.js`.
