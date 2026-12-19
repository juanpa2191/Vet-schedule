# Reporte de implementación: fórmula médica (ADR-0012)

```text
Cambio                2026-12-19-alta (fase 6 del plan v1, junto con ADR-0011)
Estado                COMPLETADA
Spec                  la del registro base: ../../0009-clinicalRecords/2026-12-19-alta/00-spec.md
Dependencia nueva     pdfkit ^0.17.2 (servidor), la que nombran el ADR y DEC-027; npm audit sin vulnerabilidades de producción
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0021_prescriptions.sql`: `tbl_prescriptions` con FK `(clr_id, clr_type)` a la base, `cli_id` y número consecutivo único por clínica, consulta de origen opcional (FK a la consulta), diagnóstico y observaciones; `tbl_prescription_items` con orden único, medicamento, dosis, frecuencia y duración obligatorios y cantidad positiva. `0022`: permisos 250–255 (Administrador y Veterinario todos; Auxiliar, ver e imprimir) |
| Reglas puras | `prescriptionsTerms.js`: campos e ítems, filas en orden, línea legible por medicamento, cambios por posición ("medicamento.2"), qué falta para cerrar |
| `clinical/prescriptions` | `save_prescription` (crear bloqueando CLINICA y MASCOTA, en ese orden, para el número; o editar abierta: los medicamentos se reemplazan juntos), `close_prescription` (al menos un medicamento y firma cargada; tarjeta por la base), `correct_prescription` (cerrada, responsable, motivo, conserva un medicamento), `get_prescription`, `get_prescription_origins` (consultas no anuladas de la mascota), `get_prescription_pdf` (permiso 255, solo cerradas, sin guardar ni caché) |
| `common/services/pdf.service.js` | `renderPrescriptionPdf`: solo presenta; encabezado de la clínica, número y fecha en su zona horaria, "Corregida el …" si aplica, propietario, paciente, diagnóstico, medicamentos, observaciones, firma (PNG o JPEG) y tarjeta. Registrado en `REUSE_CATALOG` |
| Pantallas | "Nueva fórmula" en la ficha; diálogo con consulta de origen, diagnóstico, medicamentos en lista editable (tarjetas en el celular, tabla desde md) y "Guardar y cerrar"; en el detalle, resumen, editar, cerrar, corregir e "Imprimir PDF" (descarga) |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 33 suites, 209 tests (incluye el PDF real con y sin firma y con salto de página) |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 24 archivos, 81 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 22 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| Medicamento sin dosis / cantidad 0 | 400 "Falta la dosis en un medicamento." · 400 "La cantidad es un entero de 1 a 9999." |
| Dos fórmulas creadas al mismo tiempo | 201 y 201, números 1 y 2 |
| PDF de una abierta / cerrar sin firma cargada | 409 · 400 "necesitas tu firma cargada" |
| Cargar la firma, cerrar y pedir el PDF | 200 · `application/pdf` de 2,7 KB con la firma embebida |
| La auxiliar imprime / crea una fórmula | 200 · 403 |
| Corregir dejando sin medicamentos / cambiando la dosis | 400 · 200; el PDF dice "Corregida el …" con la dosis nueva |
| Fórmula desde una consulta anulada | 400 "La consulta de origen está anulada." |
| Línea de tiempo | "Fórmula N.º 2 · Otitis externa" junto a la consulta y la vacuna |

## Desvíos y pendientes

- **El PDF se descarga** desde el detalle (no se abre en otra pestaña): abrir una pestaña después de esperar la respuesta lo bloquean los navegadores.
- La consulta de origen solo se valida cuando cambia, para no impedir editar una fórmula cuya consulta se anuló después.
- Imprimir no se audita en la v1 (ADR). Sin prueba en el navegador.
