# ADR-0006: Catálogos veterinarios (especies, razas y vacunas)

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19 (ver "Cambios").

## Fecha

2026-12-19

## Contexto

La mascota se clasifica por especie y raza, y la vacunación elige la vacuna de una lista. El alcance aprobado pide "catálogos mínimos con la opción *otro* en texto libre": datos limpios para filtrar y reportar, sin bloquear el caso raro (un hurón, una raza criolla).

## Problema

Qué catálogos entran, si son globales o de la clínica, y cómo convive el catálogo con el texto libre.

## Estado actual

No existen. **CONFIRMADO**: el patrón de catálogos de la plantilla (`defineMaster` en el servidor, `MasterPage` en el cliente, [DEC-020](../decisiones/DEC-020-patron-maestro-servidor.md), [DEC-021](../decisiones/DEC-021-vista-maestro-cliente.md)) está documentado pero **no implementado**: [`PROJECT_STATE`](../PROJECT_STATE.md) lo deja para el primer módulo que lo necesite. Este es ese módulo.

## Decisión

1. **Tres catálogos de nivel 1** en el área `admin` ([DEC-017](../decisiones/DEC-017-areas-idioma-nombres.md)):

   | Módulo | Tabla | Prefijo | Alcance | Campos propios |
   | --- | --- | --- | --- | --- |
   | `admin/species` | `tbl_species` | `spe` | Global (sin `cli_id`) | `spe_name` |
   | `admin/breeds` | `tbl_breeds` | `bre` | Global | `spe_id`, `bre_name` |
   | `admin/vaccines` | `tbl_vaccines` | `vcn` | De la clínica (`cli_id`) | `vcn_name`, `spe_id` (NULL = cualquier especie), `vcn_booster_days` (NULL = sin refuerzo sugerido) |

2. **Especies y razas globales**, sembradas (perro, gato, ave, conejo, hurón, roedor, reptil, equino, bovino… y las razas más comunes de perro y gato). El administrador puede agregar más. **Vacunas de la clínica**, con una semilla inicial que la clínica ajusta (nombre comercial, especie, días de refuerzo).
3. **"Otro" vive en la mascota y en la vacunación, no en el catálogo:** `pet_species_other`, `pet_breed_other`, `vac_vaccine_other`. Regla: o se elige del catálogo o se escribe el texto, nunca los dos ni ninguno (`CHECK`). Ver [ADR-0008](0008-pets.md) y [ADR-0011](0011-vaccinations.md).
4. **Se construye aquí el patrón de catálogos de la plantilla** (`defineMaster` + `MasterPage`), y los tres catálogos lo usan. `MasterPage` y lo que se cree para él se registran en [`REUSE_CATALOG`](../REUSE_CATALOG.md).
5. Nombre único entre no eliminados: por catálogo (especies), por especie (razas) y por clínica (vacunas), con columna generada `*_name_active` ([`DATABASE_STANDARD`](../standards/DATABASE_STANDARD.md), indexación 6).
6. Eliminación bloqueada si el registro está en uso (una raza usada por una mascota, una vacuna usada en una vacunación): se desactiva.

## Justificación

- Especies y razas son las mismas para cualquier clínica: globales evitan duplicar la semilla. Las vacunas cambian por clínica (marcas que compra, esquemas que sigue).
- El texto "otro" en la mascota no ensucia el catálogo con valores de un solo uso, y el catálogo sigue sirviendo para filtrar.

## Alternativas consideradas

### Agregar "Otro" como fila del catálogo y un campo de texto aparte

Habitual, pero deja dos formas de decir lo mismo y complica los filtros.

### Catálogos libres por clínica para todo

Más flexible, pero obliga a cada clínica a sembrar y mantener especies y razas.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_species ||--o{ tbl_breeds : "spe_id"
  tbl_species ||--o{ tbl_vaccines : "spe_id (opcional)"
  tbl_clinics ||--o{ tbl_vaccines : "cli_id"
```

## Reglas de negocio

- Una raza pertenece a una especie; en la mascota, la raza debe ser de la especie elegida (FK compuesta `(spe_id, bre_id)`).
- Los días de refuerzo de la vacuna solo **sugieren** la fecha de la próxima dosis; el veterinario decide ([ADR-0011](0011-vaccinations.md)).

## Seguridad

Lo de cualquier catálogo de la plantilla. Las vacunas se filtran por la clínica de la sesión.

## Autorización

Permisos en el rango 110–139: `view`, `create`, `edit`, `delete`, `changeStatus` por catálogo ([DEC-043](../decisiones/DEC-043-nombres-dominio-veterinaria.md)). Ver: todos los perfiles. Gestionar: Administrador.

## Auditoría

Técnica (columnas de autoría), según [ADR-0002](0002-auditoria-trazabilidad.md), decisión 9.

## Validaciones

Nombre obligatorio, hasta 80 caracteres; `vcn_booster_days` entre 1 y 1095.

## Integridad de datos

`UNIQUE` de nombre entre no eliminados; FK de raza a especie; `UNIQUE (spe_id, bre_id)` para las FK compuestas.

## Transacciones

Entidades de bloqueo `ESPECIE`, `RAZA`, `VACUNA` al final de `LOCK_ORDER` ([DEC-019](../decisiones/DEC-019-catalogos-orden-bloqueo.md)).

## Consecuencias

### Positivas

- Datos limpios para filtrar mascotas y vacunas, sin bloquear el caso raro.
- El patrón de catálogos queda construido para los que vengan (motivos de anulación, medicamentos, tipos de cita).

### Negativas

- Este módulo carga con construir `defineMaster` y `MasterPage`: es más grande que un catálogo normal.

## Riesgos

- Semilla de razas muy larga o mal escrita: se siembra una lista corta y se deja crecer.

## Impacto técnico

### Frontend

`MasterPage` y tres pantallas de catálogo; selectores con buscador para especie, raza y vacuna.

### Backend

`defineMaster` y tres módulos en `admin/`.

### Base de datos

Tres tablas y su semilla.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Patrón de catálogos | Documentado, sin código | `defineMaster` + `MasterPage` | Construirlo |
| Catálogos | No existen | Tres catálogos con semilla | Migraciones, módulos y pantallas |

## Brechas identificadas

Catálogo de medicamentos para la fórmula: fuera de la v1 (texto libre, [ADR-0012](0012-prescriptions.md)).

## Plan de implementación

Fase 2 de [`docs/plan-v1.md`](../../docs/plan-v1.md), terminada el 2026-12-19.

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: especies, razas, vacunas y el patrón de catálogos (`defineMaster`, `MasterPage`) | [`0006-veterinaryCatalogs/2026-12-19-alta/`](0006-veterinaryCatalogs/2026-12-19-alta/01-implementacion.md) | Terminado (verificado en vivo por la API; sin prueba en navegador) |

## ADR relacionados

[ADR-0005](0005-clinicSettings.md), [ADR-0008](0008-pets.md), [ADR-0011](0011-vaccinations.md).

## Referencias

[`SIMPLE_CRUD`](../patterns/SIMPLE_CRUD.md), [`CRUD_STANDARD`](../standards/CRUD_STANDARD.md).
