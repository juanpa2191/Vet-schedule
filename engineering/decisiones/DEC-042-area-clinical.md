# DEC-042 — Área `clinical` para la atención veterinaria

**Fecha:** 2026-12-19 · **Tipo:** Propuesta (pasa a Obligatoria cuando Juan la apruebe y se implemente el primer módulo del área) · **ADR:** [0005](../adr/0005-clinicSettings.md), [0009](../adr/0009-clinicalRecords.md)

## Contexto

Los módulos de la v1 (propietarios, mascotas, historia clínica, consulta, vacunación, fórmula y agenda) no caben en ninguna de las áreas base (`auth`, `security`, `app`, `admin`). [DEC-017](DEC-017-areas-idioma-nombres.md) exige una ficha aprobada antes de crear un área.

## Decisión

- **Área nueva `clinical/`**: todo lo que se hace con el paciente y su propietario. URL `/api/clinical/<módulo>`, servidor en `server/src/modules/clinical/`, pantallas en `client/src/views/clinical/`.
- Módulos del área: `owners`, `pets`, `clinicalRecords`, `consultations`, `vaccinations`, `prescriptions`, `appointments`.
- Los catálogos veterinarios (`species`, `breeds`, `vaccines`) y los datos de la clínica (`clinicSettings`) van en `admin/`, como manda DEC-017.
- Toda consulta del área lleva el alcance de clínica resuelto desde la sesión, vigilado por un test guardián ([ADR-0005](../adr/0005-clinicSettings.md), decisión 2).
- Grupo del menú "Atención", entre "General" y "Seguridad".

## Descartado

- **Un área por módulo** (`patients/`, `agenda/`, `records/`): más prefijos para un dominio pequeño y muy relacionado.
- **Poner todo en `app/`:** `app/` es para lo transversal.

## Qué implica

- Registrar el área en [`MODULE_STANDARD`](../standards/MODULE_STANDARD.md), "Dónde vive un módulo".
- Ninguna otra área nueva sin su propia ficha.

## Dónde

`server/src/modules/clinical/`, `client/src/views/clinical/`, `server/src/modules/main.routes.js`.
