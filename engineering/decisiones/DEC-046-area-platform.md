# DEC-046 — Área `platform` para administrar las clínicas

**Fecha:** 2026-12-22 · **Tipo:** Obligatoria · **ADR:** [0015](../adr/0015-multiClinic.md)

## Contexto

Vender la app a varias veterinarias exige crear clínicas y su primer usuario. Ninguna área existente sirve: `admin/` administra la propia clínica y `security/` sus usuarios. Juan aprobó el área con ADR-0015 el 2026-12-22.

## Decisión

- **Área `platform`:** servidor en `server/src/modules/platform/<módulo>/`, prefijo `/api/platform/`, pantallas en `client/src/views/platform/<módulo>/`. Primer módulo: `platform/clinics` (listar, consultar, crear con su primer Administrador, editar, suspender o reactivar).
- **Solo para la clínica reservada "Plataforma"** (`PLATFORM_CLINIC_ID`): cada ruta lleva `requirePlatform` (404 para otra clínica) además de `requirePermission`. Permisos 900–999 (`platform.*`).
- **Fuera del alcance de clínica:** sus services corren con `runWithoutClinicScope` ([DEC-045](DEC-045-alcance-clinica-central.md)), y por eso nunca leen datos clínicos ni de propietarios.
- **Los permisos de la plataforma** (900–903 y gestionar especies y razas) no se ven ni se asignan desde otra clínica (`isPlatformOnlyPermission` en `security/permissions`).

## Descartado

- **Usar `admin/`:** mezclaría lo que administra cada clínica con lo que administra el dueño de la plataforma, y un permiso mal asignado abriría el alta de clínicas.

## Dónde

`server/src/modules/platform/` · `common/middlewares/requirePlatform.middleware.js` · `common/constants/platform.constants.js` · `client/src/views/platform/`
