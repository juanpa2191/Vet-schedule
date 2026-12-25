# Reporte de implementación: historial de cambios legible (fase 11, bloque A, fichas 11.1–11.4)

Fecha: 2026-12-25. Propuesta aprobada: [`propuesta.md`](propuesta.md).

| | |
| --- | --- |
| Implementado | El detalle del registro clínico devuelve cada cambio de la bitácora con `kind` (`reference`, `date`, `datetime`, `text`) y, para las referencias, `oldText`/`newText` con el nombre de la mascota (y su número de historia), del veterinario, de la vacuna, del lote del inventario (producto, lote y vencimiento) o la fecha de la consulta de origen. El cliente muestra esos textos y formatea las fechas con `fDateTime` / `fDateOnly`. La bitácora no cambió |
| Archivos | `server/src/common/services/auditDisplay.service.js` (nuevo), `server/src/modules/clinical/clinicalRecords/clinicalRecords.service.js`, `client/src/views/clinical/clinicalRecords/clinicalRecordTerms.js`, `client/src/views/clinical/clinicalRecords/components/ClinicalRecordDialog.jsx`, `engineering/REUSE_CATALOG.md`, `engineering/debt/TECHNICAL_DEBT.md`, `e2e/tests/03-clinic-a-vet.spec.js` |
| Arquitectura | Traducción al leer en el servidor (alternativa recomendada de la propuesta): una consulta por tipo de referencia para todo el historial, filtrada por la clínica de la sesión; una referencia que no aparece se muestra como "(no disponible)" |
| Verificación | Tests unitarios del servidor y del cliente; el recorrido e2e verifica que el historial de la consulta muestra el nombre de la mascota y no un UUID ni una fecha ISO |
| Tests | `server/test/common/services/auditDisplay.service.test.js` (6 casos), un caso nuevo en `clinicalRecords.service.test.js`, `client/test/views/clinical/clinicalRecordTerms.test.js` (3 casos) |
| Riesgos | Un campo de id nuevo que no se agregue a `AUDIT_FIELD_KINDS` se sigue mostrando como hoy |
| Pendiente | Ninguno |
| Documentación | `REUSE_CATALOG` (fila nueva), deuda cerrada, ADR-0009 ("Cambios") |
