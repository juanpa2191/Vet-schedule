# Reporte de implementación: vacunación (ADR-0011)

```text
Cambio                2026-12-19-alta (fase 6 del plan v1, junto con ADR-0012)
Estado                COMPLETADA (carnet en PDF, recordatorios y desparasitación quedan fuera de la v1)
Spec                  la del registro base: ../../0009-clinicalRecords/2026-12-19-alta/00-spec.md
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0020_vaccinations.sql`: `tbl_vaccinations` con FK `(clr_id, clr_type)` a la base y `CHECK` de tipo, vacuna del catálogo o escrita (`ck_vaccinations_vaccine_one`), laboratorio, lote, vencimiento del lote, próxima dosis (con índice para los recordatorios) y observaciones. `0022`: permisos 240–244 (Administrador y Veterinario todos; Auxiliar, ver y registrar) |
| Reglas puras | `vaccinationsTerms.js`: campos, próxima dosis sugerida (atención + días de refuerzo), lote vencido y próxima dosis contra el día de atención en la hora de la clínica, vacuna de la especie |
| `clinical/vaccinations` | `save_vaccination` (registrar con el registro base bloqueando la mascota, nombrando al veterinario responsable; o editar abierta: solo el responsable), `close_vaccination` (firma del responsable con tarjeta), `correct_vaccination` (cerrada, responsable, motivo, algo tiene que cambiar), `get_vaccination`, `preview_next_dose`, `get_pet_vaccinations` (carnet: las cerradas) |
| Base (ADR-0009) | `get_vets_select` (veterinarios activos de la clínica con tarjeta, para que el auxiliar nombre al responsable); resumen de la vacunación en la línea de tiempo ("Rabia · próxima dosis …"); `assertResponsibleVet`, `historyIdempotencyTarget` y `columnChanges` compartidos por los subtipos |
| Compartido nuevo | `addDaysToDateOnly` en `date.utils.js` |
| Pantallas | "Registrar vacuna" en la ficha; diálogo con veterinario responsable, vacuna del catálogo (filtrada por especie) o escrita, próxima dosis sugerida y editable; "Guardar y cerrar" solo cuando quien registra es el responsable; carnet de vacunas en la ficha; resumen, editar, cerrar y corregir desde el detalle |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 33 suites, 209 tests (todo el servidor) |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 24 archivos, 81 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 22 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| La auxiliar pide la lista de veterinarios y la próxima dosis de la rabia | La veterinaria · 365 días, fecha del año siguiente |
| Vacuna felina a un perro / catálogo y texto a la vez / lote vencido | 400 con el mensaje de cada regla |
| La auxiliar registra nombrando a la veterinaria; repite con la misma clave | 201 y el mismo `clrId` |
| La auxiliar intenta cerrar | 403 |
| La veterinaria edita el lote y cierra | 200 · 200; el carnet muestra Rabia, lote y próxima dosis |
| Corregir sin cambios / cambiando el laboratorio | 400 · 200; historial CORRECT con `vac_laboratory` Zoetis → MSD y el motivo |

## Desvíos y pendientes

- **Reintento sin fecha de atención** (también en la consulta): la clave de idempotencia incluía la fecha "ahora" del servidor, así que el reintento de una creación sin fecha respondía 422. Corregido: "ahora" se fija dentro de la operación y no entra al contenido de la clave. Lo destapó la prueba en vivo.
- **Desparasitación no entra en la v1** (valor por defecto mientras Juan no diga otra cosa): sería un subtipo más con la forma de la vacunación.
- Sin carnet en PDF ni recordatorios automáticos ("Brechas" del ADR). Sin prueba en el navegador.
