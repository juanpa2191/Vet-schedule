# Reporte de implementación: propietarios y mascotas (ADR-0007 y ADR-0008)

```text
Cambio                2026-12-19-alta (fase 3 del plan v1)
Estado                COMPLETADA
Desglose              fase 3 de docs/plan-v1.md, implementada en orden por la misma sesión; un solo reporte para los dos ADR
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0013_owners_consents.sql` (`tbl_owners`, documento único por clínica entre no eliminados, `UNIQUE (cli_id, own_id)`; `tbl_data_consents`, solo de inserción salvo la revocación); `0014_pets.sql` (`tbl_pets` con FK compuesta al propietario y a la raza, número de historia y microchip únicos por clínica, `CHECK` de especie, raza, sexo, estado reproductivo, microchip y fechas); `0015` (grupo "Pacientes", páginas 201 y 210, permisos 200–205 y 210–215) |
| Permisos (matriz de ADR-0005) | Administrador: todo. Veterinario y Auxiliar: ver, crear, editar y registrar o revocar la autorización. Fallecimiento: Administrador y Veterinario. Desactivar y eliminar: solo Administrador |
| Bloqueo | `PROPIETARIO` y `MASCOTA` después de `CLINICA` en `LOCK_ORDER` (DEC-043). Crear una mascota bloquea la clínica (consecutivo), el propietario y la especie y raza elegidas |
| Compartido nuevo | `date.utils.js`, `clinicCalendar.service.js` (`clinicToday`), `taxId.utils.js` (el NIT sale de `clinicSettingsTerms.js`), `phone.utils.js` (móvil a E.164); `MasterPage` con `dialog` y `extraActions` |
| `clinical/owners` | Listado con búsqueda por documento, nombre o móvil; alta con la autorización en la misma transacción (DOM-04); un documento repetido responde 409 con el propietario existente (DEC-036); registrar una autorización nueva (cambio de canales) y revocar todo lo vigente con motivo; con mascotas no se elimina |
| `clinical/pets` | Número de historia consecutivo por clínica; especie del catálogo o escrita y raza de esa especie (DOM-07); edad aproximada convertida por el servidor en fecha estimada (`petsTerms.js`); edad calculada con el "hoy" de la clínica; microchip de 15 dígitos único; cambio de propietario auditado; registrar, corregir o quitar el fallecimiento (no futuro, no antes del nacimiento) |
| Pantallas | `views/clinical/owners` (diálogo con autorización, aviso de duplicado con "Abrir propietario", ficha con historia de autorizaciones y mascotas) y `views/clinical/pets` (diálogo con especie y raza dependientes, fecha o edad aproximada; ficha con edad y fallecimiento) |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 27 suites, 154 tests |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 20 archivos, 70 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 15 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| Alta sin autorización / con autorización dos veces con la misma clave | 400 · 201 y 201 con el mismo `ownId` (un registro); documento "1.020.304.050" guardado como `1020304050` y móvil "300 123 4567" como `+573001234567` |
| Documento repetido / NIT con dígito malo y móvil inválido | 409 con `ownId` y nombre del existente · 400 con los dos mensajes |
| Mascota perro Beagle con edad 3 años 2 meses | Historia 1, nacimiento 2023-10-19 estimado, edad 3 años 2 meses |
| Raza de gato para un perro / erizo escrito con fecha / microchip repetido | 400 · historia 2 · 409 "ya está registrado en Luna (historia 1)" |
| Cuatro altas de mascota simultáneas | Historias 3, 4, 5 y 6, sin repetir |
| Fallecimiento futuro / antes del nacimiento / válido | 400 · 400 · 200 |
| Eliminar un propietario con mascotas | 409 "tiene 2 mascotas. Puedes desactivarlo." |
| Revocar y registrar una autorización nueva | La ficha muestra la nueva vigente (SMS) y la anterior revocada con su motivo |
| Auxiliar: ver mascotas / registrar fallecimiento / eliminar / registrar autorización | 200 · 403 · 403 · 201 |

## Desvíos y pendientes

- **Un propietario por mascota** (la pregunta seguía abierta): se tomó lo que proponía ADR-0008; varios se pueden agregar después con una tabla puente.
- **Raza opcional:** ADR-0008 pedía especie y raza "una de las dos"; quedó la especie obligatoria y la raza opcional (a lo sumo una), anotado en el ADR.
- **Eliminar una mascota** no revisa todavía registros clínicos ni citas: esas tablas llegan con ADR-0009 y ADR-0013, que agregan su conteo. Lo mismo la guarda de DOM-10.
- Sin conciliación de DOM-04 (propietario activo sin ninguna autorización) ni prueba en navegador; las pantallas se probaron con tests de componente.
- Pendiente legal de ADR-0007 sigue abierto: tiempo de conservación y supresión de datos con historia clínica.
