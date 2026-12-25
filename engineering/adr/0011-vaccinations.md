# ADR-0011: Vacunación

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19 (ver "Cambios"). El carnet en PDF se sumó el 2026-12-25 y los recordatorios con ADR-0018.

## Fecha

2026-12-19

## Contexto

Es la atención más frecuente y la que más trae de vuelta al cliente. El alcance aprobado la describe con vacuna del catálogo, laboratorio, lote y fecha de la próxima dosis. Muchas veces la aplica el auxiliar.

## Problema

Cómo se registra con rapidez, quién la firma, y de dónde sale la fecha de la próxima dosis.

## Estado actual

No existe. Depende de [ADR-0006](0006-veterinaryCatalogs.md) y [ADR-0009](0009-clinicalRecords.md).

## Decisión

1. **Módulo `clinical/vaccinations`**, subtipo `VACCINATION`. Tabla `tbl_vaccinations` (prefijo `vac`), clave `clr_id`.
2. **Campos:** vacuna del catálogo (`vcn_id`) o texto (`vac_vaccine_other`), laboratorio, lote, fecha de vencimiento del lote (opcional), fecha de próxima dosis y observaciones.
3. **Fecha de próxima dosis sugerida por el servidor:** al elegir la vacuna, la pantalla pide `preview_next_dose` (fecha de atención + días de refuerzo de la vacuna) y la muestra. El veterinario puede cambiarla, porque el esquema depende del paciente; se guarda lo que él decide. Es una excepción declarada a "las fechas derivadas no se capturan" ([`DOMAIN_STANDARD`](../standards/DOMAIN_STANDARD.md)): la fecha es una decisión clínica, no un cálculo.
4. **La vacuna debe servir para la especie de la mascota** (o ser de cualquier especie).
5. **Registro rápido:** el auxiliar la registra en `OPEN` nombrando al veterinario responsable; el veterinario la cierra. Si quien registra es el veterinario responsable, guarda y cierra en un paso.
6. **Carnet de vacunas:** la ficha de la mascota lista sus vacunas cerradas con la próxima dosis. Desde el 2026-12-25 el botón "Carnet en PDF" de la ficha descarga el carnet de vacunas y desparasitación (`get_vaccination_card_pdf`, permiso 245 para los tres perfiles): datos de la clínica, de la mascota y del propietario (solo nombre y teléfono), las vacunas y desparasitaciones cerradas con su próxima fecha, "corregida el …" y sin firma escaneada; se genera al pedirlo y no se guarda ([propuesta](0011-vaccinations/2026-12-25-carnet-pdf/propuesta.md)).

## Justificación

- Sugerir y no imponer la próxima dosis ahorra cálculo sin quitarle la decisión al veterinario.
- Dejar que el auxiliar registre y el veterinario cierre refleja cómo trabaja una clínica sin saltarse la firma.

## Alternativas consideradas

### Fecha de próxima dosis calculada y fija

Cumple el estándar al pie de la letra, pero no sirve cuando el esquema del paciente es otro.

### Vacunación dentro de la consulta

Obliga a abrir una consulta completa para una vacuna; OkVet las maneja como registros separados.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinical_records ||--o| tbl_vaccinations : "clr_id"
  tbl_vaccines ||--o{ tbl_vaccinations : "vcn_id"
```

## Reglas de negocio

- Vacuna del catálogo o texto, uno de los dos (`CHECK`).
- Próxima dosis posterior a la fecha de atención; lote vencido a la fecha de atención se rechaza.

## Seguridad

Alcance de clínica.

## Autorización

Rango 240–249: `clinical.vaccinations.view`, `create`, `edit` (abierta), `close`, `correct` y `printCard` (245, el carnet en PDF; los tres perfiles).

## Auditoría

Funcional ([ADR-0009](0009-clinicalRecords.md)).

## Validaciones

Lote hasta 40 caracteres; laboratorio hasta 80.

## Integridad de datos

FK a la base y al catálogo; `CHECK` de vacuna/otro.

## Transacciones

Las de [ADR-0009](0009-clinicalRecords.md). Crear bloquea `MASCOTA`.

## Concurrencia

Igual que [ADR-0009](0009-clinicalRecords.md).

## Fuente de verdad

La vacunación cerrada. Los recordatorios futuros leerán `vac_next_dose_date`.

## Inmutabilidad

La de [ADR-0009](0009-clinicalRecords.md).

## Consecuencias

### Positivas

- Registro en segundos y fecha de próxima dosis lista para los recordatorios.

### Negativas

- Una excepción declarada al estándar de fechas.

## Riesgos

- Vacunaciones que el veterinario no cierra: aparecen en su lista de registros abiertos.

## Impacto técnico

### Frontend

Diálogo de vacunación desde la ficha de la mascota; lista de vacunas en la ficha.

### Backend

Módulo `clinical/vaccinations` con `preview_next_dose`.

### Base de datos

`tbl_vaccinations`.

### Infraestructura

No aplica.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Vacunación | No existe | Subtipo con próxima dosis sugerida | Todo |

## Brechas identificadas

Ninguna de las de la v1: el carnet en PDF (2026-12-25), los recordatorios ([ADR-0018](0018-reminders.md)) y la desparasitación ([ADR-0021](0021-dewormings.md)) ya están. La foto de la mascota en el carnet llega con los adjuntos ([ADR-0020](0020-attachments.md)).

## Plan de implementación

Fase 6 de [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: registrar (el auxiliar nombra al veterinario), editar abierta, cerrar, corregir, próxima dosis sugerida y carnet de vacunas | [`0011-vaccinations/2026-12-19-alta/`](0011-vaccinations/2026-12-19-alta/01-implementacion.md) | Terminado; verificado en vivo por la API, sin prueba en navegador |
| 2026-12-23 | Lote del inventario: obligatorio si la vacuna tiene productos, una dosis se descuenta al cerrar, se devuelve al anular y se mueve al corregir ([ADR-0016](0016-inventory.md), decisión 8) | [`0016-inventory/2026-12-23-alta/`](0016-inventory/2026-12-23-alta/01-implementacion.md) | Terminado |
| 2026-12-25 | Carnet de vacunas y desparasitación en PDF: botón en la ficha, permiso 245, vacunas y desparasitaciones cerradas con "corregida el …" (fase 12, bloque B) | [`0011-vaccinations/2026-12-25-carnet-pdf/`](0011-vaccinations/2026-12-25-carnet-pdf/01-implementacion.md) | Terminado; verificado en vivo por la API; e2e solo en el CI |

## ADR relacionados

[ADR-0006](0006-veterinaryCatalogs.md), [ADR-0009](0009-clinicalRecords.md).

## Referencias

Documento de alcance v1 (2026-12-17).
