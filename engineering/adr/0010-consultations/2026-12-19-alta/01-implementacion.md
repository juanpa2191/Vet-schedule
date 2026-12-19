# Reporte de implementación: consulta (ADR-0010)

```text
Cambio                2026-12-19-alta (fase 5 del plan v1)
Estado                COMPLETADA (el cierre con cita queda para la fase 7, con la agenda)
Spec                  la del registro base: ../../0009-clinicalRecords/2026-12-19-alta/00-spec.md
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0018_consultations.sql`: `tbl_consultations` (FK `(clr_id, clr_type)` a la base con `CHECK` de tipo, signos vitales en `DECIMAL` y `SMALLINT` con `CHECK` de rangos posibles, diagnósticos, planes y próximo control) y `tbl_consultation_exams` (un sistema por fila, `UNIQUE (clr_id, cex_system)`). `0019`: permisos 230–234 (Administrador y Veterinario todos; Auxiliar, ver) |
| Reglas puras | `consultationsTerms.js`: campos y columnas, rangos, medida como texto con su escala (sin `Number` al guardar), qué falta para cerrar, qué cambió (columnas y sistemas) |
| `clinical/consultations` | `save_consultation` (crear con el registro base bloqueando la mascota, o editar abierta: solo el responsable), `close_consultation` (motivo, peso y un diagnóstico; firma del responsable con tarjeta), `correct_consultation` (cerrada, responsable, motivo aparte, algo tiene que cambiar; los cambios van en la operación de la fila CORRECT), `get_consultation`, `get_pet_weight_history` |
| Base (ADR-0009) | La línea de tiempo trae un resumen (motivo y diagnóstico); el detalle muestra también lo editado mientras estaba abierta (como "Editado"); eliminar una mascota con registros clínicos responde 409 |
| Compartido nuevo | `MeasureField` (medida con unidad, texto canónico) |
| Pantallas | "Nueva consulta" en la ficha de la mascota; formulario por secciones con examen por sistemas; "Guardar y cerrar"; en el detalle, editar, cerrar y firmar (con confirmación) y corregir con motivo; curva de peso en la ficha |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 30 suites, 183 tests |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 22 archivos, 76 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 19 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| La veterinaria crea una consulta incompleta; repite con la misma clave | 201 y el mismo `clrId` |
| Temperatura 50 °C | 400 "fuera del rango posible (25 a 45)" |
| Cerrar incompleta | 400 "falta el peso y un diagnóstico (presuntivo o final)" |
| El administrador intenta editar la consulta de la veterinaria | 403 |
| Completar (peso "12.5" → `12.500`) y cerrar; editar ya cerrada | 200 · 200 · 409 |
| Corregir sin cambios / con el peso | 400 "No hay cambios para corregir." · 200 |
| Detalle | Historial CREATE, EDIT, CLOSE, CORRECT; en CORRECT, `con_weight_kg` 11.900 → 12.000 con el motivo |
| Curva de peso y línea de tiempo | Pesos de las consultas cerradas; resumen "Vómito y decaimiento · Gastroenteritis" |
| La auxiliar crea una consulta / se intenta eliminar la mascota | 403 · 409 "tiene 1 registro clínico" |

## Desvíos y pendientes

- **Peso `DECIMAL(7,3)`** y no `(6,3)`: con `(6,3)` el máximo es 999,999 kg y la regla del ADR admite hasta 2000 kg. Anotado en el ADR.
- **Corrige solo el veterinario responsable.** ADR-0009 dejaba abierta la corrección por un administrador; quedó cerrada por defecto hasta que Juan decida.
- **Cerrar con próximo control no agenda la cita todavía**: la consulta guarda la fecha; la cita se crea en la misma transacción cuando exista la agenda (fase 7, ADR-0013).
- Fecha de atención, tipo y mascota no se editan ni se corrigen: un error ahí se anula y se registra de nuevo (ADR-0009, "Inmutabilidad").
- Sin conciliación de DOM-08 ni prueba en el navegador.
