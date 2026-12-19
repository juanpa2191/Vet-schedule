# Reporte de implementación: catálogos veterinarios (ADR-0006)

```text
Cambio                2026-12-19-alta (fase 2 del plan v1)
Estado                COMPLETADA
Desglose              fase 2 de docs/plan-v1.md, implementada en orden por la misma sesión
```

## Qué quedó

| Pieza | Resultado |
| --- | --- |
| BD | `0009_veterinary_catalogs.sql` (`tbl_species`, `tbl_breeds`, `tbl_vaccines` con autoría, idempotencia y nombre único entre no eliminados); `0010` (10 especies y 25 razas de perro y gato, ids fijos `…8001-…` y `…8002-…`); `0011` (5 vacunas de la clínica por defecto, refuerzo 365 días); `0012` (páginas 102–104 bajo "Administración", permisos 110–114, 120–124 y 130–134) |
| Permisos | Administrador: los quince. Veterinario y Auxiliar: solo ver (110, 120, 130); los selectores solo piden sesión (DEC-018) |
| Patrón de servidor (DEC-020) | `common/services/master.service.js` (`defineMaster`, `createMasterService`, `masterMessages`), `common/utils/masterValidation.utils.js`, `common/utils/masterRouter.utils.js`. Guardar bloquea el registro y los catálogos que referencia en el orden de `LOCK_ORDER` (`ESPECIE`, `RAZA`, `VACUNA` al final); crear pasa por `runIdempotent`; eliminar cuenta dependientes y responde 409 |
| Catálogos | `admin/species` (global; no se elimina si tiene razas o vacunas), `admin/breeds` (especie obligatoria; nombre único dentro de la especie), `admin/vaccines` (de la clínica; especie opcional; refuerzo de 1 a 1095 días; una vacuna sin especie sale en el selector de cualquier especie) |
| Patrón de cliente (DEC-021) | `api/services/masterApi.js` (`createMasterApi`), `ui-component/extended/MasterPage.jsx` y `MasterDialog.jsx` (selector con buscador, número, texto; desactivar y eliminar confirman) |
| Pantallas | `views/admin/species`, `breeds`, `vaccines`; rutas en `MainRoutes.jsx`; íconos `Pets`, `Category`, `Vaccines` en el menú |
| Herramienta | `engineering/tooling/prisma-rename-relations.mjs`: renombra las relaciones de autoría que deja `prisma db pull` |

## Verificación

| Qué | Resultado |
| --- | --- |
| Servidor `npm run lint` / `npm test` | Sin errores · 25 suites, 133 tests |
| Cliente `npm run lint` / `npm test` / `npm run build` | Sin errores · 18 archivos, 64 tests · build correcto |
| BD desde cero (MySQL 8.4) y `prisma migrate diff` | 12 migraciones aplicadas · sin diferencias con `schema.prisma` |

## Prueba en vivo por la API (servidor contra MySQL 8.4)

| Escenario | Resultado |
| --- | --- |
| Selector de especies; listado de razas con el nombre de la especie | Ordenados por nombre; `speIdName` en cada fila |
| Crear una raza dos veces con la misma clave | 201 las dos veces, el mismo `breId` (un solo registro) |
| Repetir el nombre en otra mayúscula / crear sin especie | 409 "Ya existe una raza con ese nombre." · 400 "Falta la especie." |
| Eliminar "Perro" | 409 "No se puede eliminar la especie: tiene 20 razas." |
| Vacuna con refuerzo 0 o 2000 / con 180 | 400 con el rango · 201 |
| Veterinaria: ver razas / crear una raza | 200 · 403 |
| Selector de vacunas para perro; razas de gato | Incluye las de perro y las que no tienen especie (Rabia) · solo razas de gato |

## Desvíos y pendientes

- La prueba en vivo encontró que un refuerzo de 0 pasaba la validación y llegaba al `CHECK` de la BD (500). Se corrigió la regla de enteros (vacío es opcional, el 0 se valida) y quedó un test.
- Los mensajes de validación del patrón no tienen género: la etiqueta trae su artículo ("Falta la especie.").
- Sin prueba en el navegador ni corrida del verificador funcional en `npm run qa`: las pantallas se probaron con tests de componente.
- El refresco en tiempo real de los selectores (`SelectSocket`, DEC-018) no existe todavía: un selector abierto se actualiza al volver a abrir el diálogo.
- `createMasterApi` recibe también `idField`, que DEC-021 no listaba: lo necesita para armar los parámetros de cada llamada.
