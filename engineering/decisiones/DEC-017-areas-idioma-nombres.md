# DEC-017 — Áreas registradas, código en inglés y nombres fijados antes de construir

**Tipo:** Obligatoria · Base · **ADR:** —

## Contexto

Sin una lista cerrada, cada módulo nuevo inventaba su prefijo de URL y su carpeta (`/api/masters/`, `pages/admin/`), a veces copiados de guías de otros proyectos, y los nombres mezclaban idiomas y formatos (`identity-documents`, `tiposIdentificacion`).

## Decisión

- **Áreas registradas** en [`MODULE_STANDARD`](../standards/MODULE_STANDARD.md), "Dónde vive un módulo". Base: `auth`, `security`, `app`, `admin` (catálogos). Un área nueva es una ficha DEC aprobada antes de escribir código.
- **Código, tablas, rutas y nombres técnicos en inglés**; lo que ve el usuario, en español.
- **Módulo de varias palabras:** carpeta, archivos y segmento de URL en camelCase (`identityDocuments`); acciones en snake_case (`save_identity_document`); tabla en snake_case plural (`tbl_identity_documents`).
- **Antes de construir un módulo se fija su nombre**: módulo, tabla, prefijo y entidad de bloqueo, en su spec (o en una tabla de esta ficha para un grupo de catálogos).

## Qué implica

- Un pedido que parezca necesitar un área o prefijo nuevo se detiene y se propone como decisión.
