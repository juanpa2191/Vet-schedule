# ADR-0012: Fórmula médica en PDF con firma del veterinario

## Estado

`Aceptado` el 2026-12-19: Juan pidió implementar los ADR del plan v1. Implementado el 2026-12-19 (ver "Cambios").

## Fecha

2026-12-19

## Contexto

El propietario se lleva un documento al salir: la fórmula con los medicamentos, dosis, vía, frecuencia y duración, firmada por el veterinario con su tarjeta profesional. Puede salir de una consulta o sola (una renovación).

## Problema

Cómo se arma la fórmula, cuándo queda fija para imprimir, y cómo se genera el PDF con la firma.

## Estado actual

No existe. **CONFIRMADO**: la plantilla no genera PDF. [DEC-027](../decisiones/DEC-027-reportes-listados.md) ya eligió `pdfkit` (y `exceljs`) para los reportes, pero no están instalados.

## Decisión

1. **Módulo `clinical/prescriptions`**, subtipo `PRESCRIPTION`. Tabla `tbl_prescriptions` (prefijo `prs`), clave `clr_id`, con `clr_id_consultation` opcional (la consulta de la que sale, de la misma mascota), diagnóstico y observaciones.
2. **Ítems** en `tbl_prescription_items` (prefijo `pri`): medicamento (texto), presentación, dosis, vía, frecuencia, duración, cantidad e indicaciones, con orden. Al menos un ítem para cerrar.
3. **Medicamento en texto libre en la v1**, sin catálogo ni inventario (ventas e inventario quedaron fuera).
4. **El PDF sale solo de una fórmula cerrada** (`get_prescription_pdf`), generado al pedirlo, no guardado: encabezado con los datos de la clínica, datos del propietario y de la mascota, ítems, nombre y tarjeta profesional del veterinario y su firma ([ADR-0005](0005-clinicSettings.md)), y el número de la fórmula. Si la fórmula se corrigió después de cerrada, el PDF lo dice ("corregida el …").
5. **Dependencia nueva: `pdfkit`** en el servidor, en `common/services/pdf.service.js` (presenta, no lee la BD ni calcula), alineado con [DEC-027](../decisiones/DEC-027-reportes-listados.md). Requiere aprobación ([`AGENT_WORKFLOW`](../AGENT_WORKFLOW.md), paso 6).
6. Cerrar exige que el veterinario responsable tenga tarjeta profesional y firma cargada.

## Justificación

- Generar el PDF al pedirlo, desde una fórmula cerrada, garantiza que el documento y la historia digan lo mismo, sin archivos que guardar.
- `pdfkit` es la librería que la plantilla ya eligió; usarla aquí adelanta lo que necesitarán los reportes.

## Alternativas consideradas

### Imprimir desde el navegador (HTML con estilos de impresión)

Sin dependencia en el servidor, pero el resultado cambia según el navegador y la firma queda expuesta como imagen en la página.

### Guardar el PDF generado al cerrar

Da el documento exacto que se entregó, pero exige almacenamiento de archivos, que quedó fuera de la v1.

## Modelo arquitectónico

```mermaid
erDiagram
  tbl_clinical_records ||--o| tbl_prescriptions : "clr_id"
  tbl_consultations ||--o{ tbl_prescriptions : "clr_id_consultation"
  tbl_prescriptions ||--|{ tbl_prescription_items : "clr_id"
```

## Reglas de negocio

- La consulta de origen es de la misma mascota y no está anulada.
- Al menos un ítem; cada ítem con medicamento, dosis, frecuencia y duración.

## Seguridad

El PDF solo lo pide un usuario con permiso y de la misma clínica. La firma no se sirve por fuera del PDF.

## Autorización

Rango 250–259: `clinical.prescriptions.view`, `create`, `edit` (abierta), `close`, `correct`, `print`.

## Auditoría

Funcional ([ADR-0009](0009-clinicalRecords.md)); imprimir no se audita en la v1.

## Validaciones

Textos con tope de longitud; cantidad entera positiva si viene.

## Integridad de datos

FK a la base, a la consulta de origen y de ítems a la fórmula.

## Transacciones

Las de [ADR-0009](0009-clinicalRecords.md). Generar el PDF es de lectura y va fuera de la transacción.

## Concurrencia

Igual que [ADR-0009](0009-clinicalRecords.md).

## Fuente de verdad

La fórmula cerrada en la BD; el PDF es una vista.

## Inmutabilidad

La de [ADR-0009](0009-clinicalRecords.md).

## Consecuencias

### Positivas

- Documento firmado al salir de la consulta.
- Servicio de PDF listo para el carnet de vacunas y los reportes.

### Negativas

- Primera dependencia nueva del proyecto.

## Riesgos

- **Medicamentos de control especial:** en Colombia exigen un recetario oficial que esta fórmula no reemplaza. La v1 no los distingue; queda como pendiente de validación.
- **Validez legal de la firma escaneada:** pendiente de validación.

## Impacto técnico

### Frontend

Formulario con lista editable de ítems (el componente de lista editable de la plantilla); botón Imprimir que descarga el PDF.

### Backend

Módulo `clinical/prescriptions`; `common/services/pdf.service.js`.

### Base de datos

`tbl_prescriptions`, `tbl_prescription_items`.

### Infraestructura

`pdfkit` en `server/package.json`.

## Estado actual vs arquitectura objetivo

| Área | Actual | Objetivo | Brecha |
| --- | --- | --- | --- |
| Fórmula | No existe | Subtipo con ítems y PDF firmado | Todo |
| PDF | Sin servicio | `pdf.service.js` con `pdfkit` | Dependencia y servicio |

## Brechas identificadas

Catálogo de medicamentos; envío de la fórmula por correo o WhatsApp.

## Plan de implementación

Fase 6 de [`docs/plan-v1.md`](../../docs/plan-v1.md).

## Cambios

| Fecha | Cambio | Carpeta | Estado |
| --- | --- | --- | --- |
| 2026-12-19 | Alta: crear con número por clínica, medicamentos, editar abierta, cerrar con firma, corregir y PDF con `pdfkit` | [`0012-prescriptions/2026-12-19-alta/`](0012-prescriptions/2026-12-19-alta/01-implementacion.md) | Terminado; verificado en vivo por la API, sin prueba en navegador |

## ADR relacionados

[ADR-0005](0005-clinicSettings.md), [ADR-0009](0009-clinicalRecords.md), [ADR-0010](0010-consultations.md).

## Referencias

[DEC-027](../decisiones/DEC-027-reportes-listados.md).
