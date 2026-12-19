# Reporte de implementación: base de la historia clínica (ADR-0009)

```text
Cambio                2026-12-19-alta (fase 4 del plan v1)
Estado                COMPLETADA
Spec                  00-spec.md
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0016_clinical_records.sql`: `tbl_clinical_records` (tipo, estado, atención, veterinario, cierre y anulación; `CHECK` de DOM-03 y DOM-05; FK `(cli_id, pet_id)` a la mascota; `UNIQUE (clr_id, clr_type)` para los subtipos) y `tbl_clinical_record_history`. `0017`: permisos 220 (ver la historia: los tres perfiles) y 221 (anular: Administrador y Veterinario) |
| Reglas puras | `clinicalRecordsTerms.js`: estados, transiciones, qué admite cada estado, motivo de 10 a 500, guarda de firma (DOM-09), fila del historial y `allowedActions` |
| Para los subtipos | `createClinicalRecord`, `findLockedRecord`, `transitionClinicalRecord` (cerrar, corregir, anular) que reciben el `tx`; `REGISTRO_CLINICO` en `LOCK_ORDER` después de `MASCOTA` |
| Endpoints | `pagination_clinical_records` (historia de la mascota, lo más reciente primero), `get_clinical_record` (detalle, historial y cambios por operación, acciones posibles), `get_my_open_clinical_records`, `void_clinical_record` (con clave de idempotencia opcional) |
| Pantallas | Historia clínica en la ficha de la mascota, detalle con "qué cambió" y anulación con motivo; "Tus registros abiertos" en el inicio |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 29 suites, 168 tests |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 21 archivos, 73 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 17 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo (servidor contra MySQL 8.4; registros base insertados por SQL porque todavía no hay subtipos)

| Escenario | Resultado |
| --- | --- |
| `UPDATE … SET sta_id = 3` / `CLOSED` sin fecha de cierre, por SQL | Rechazados por `ck_clinical_records_never_deleted` y `ck_clinical_records_closed` |
| Historia de la mascota | Dos registros, el más reciente primero, con el nombre del veterinario |
| "Mis registros abiertos" de la veterinaria | La consulta abierta de Luna |
| Acciones del registro abierto: la responsable / el administrador | editar, cerrar, anular · solo anular |
| Anular con motivo corto / dos veces con la misma clave / una tercera sin clave | 400 · 200 y 200 (una sola fila en el historial) · 409 "No se puede anular un registro anulado." |
| Detalle anulado | Motivo, autor y la fila `VOID` con los campos cambiados |

## Desvíos y pendientes

- `close` y `correct` quedan listos como funciones, pero sus endpoints y permisos llegan con cada subtipo (ADR-0010 a 0012). La corrección por un administrador que no es el responsable se define con la consulta.
- Sin conciliación de DOM-08 (base sin subtipo): con los subtipos.
- Eliminar una mascota con registros clínicos sigue sin bloquearse: se agrega con la consulta, cuando existan registros reales.
- Sin prueba en el navegador.
