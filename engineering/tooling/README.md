# Tooling listo para copiar

Archivos ejecutables que hacen cumplir reglas de esta plantilla. Se copian al proyecto y se adaptan; las reglas que aplican están en [`../standards/CI_STANDARD.md`](../standards/CI_STANDARD.md) y [`../standards/TESTING_STANDARD.md`](../standards/TESTING_STANDARD.md).

| Archivo | Va en el proyecto en | Qué hace | Adaptar |
| --- | --- | --- | --- |
| [`github/workflows/ci.yml`](github/workflows/ci.yml) | `.github/workflows/ci.yml` | Tres jobs: BD (MySQL vacío + migraciones + deriva de Prisma), servidor (auditoría + lint + tests), cliente (auditoría + lint + build), cada uno con resumen ([DEC-030](../decisiones/DEC-030-ci-health-check.md)) | Ramas, `TZ`, variables `VITE_*` del build, nombre de la BD temporal |
| [`github/scripts/ci-summary.mjs`](github/scripts/ci-summary.mjs) | `.github/scripts/` | Resumen con gráficos Mermaid de tests, lint por regla (en español) y tamaño del build ([DEC-033](../decisiones/DEC-033-resumen-ci.md)) | Catálogo `RULES` si se agregan reglas |
| [`github/scripts/prisma-drift.mjs`](github/scripts/prisma-drift.mjs) | `.github/scripts/` | Compara la BD de `DATABASE_URL` con `schema.prisma` (solo lectura), ignorando `NO ACTION` ↔ `RESTRICT` ([DEC-035](../decisiones/DEC-035-ci-migraciones-prisma.md)) | `MYSQL_BIN` para correrlo en Windows |
| [`server-test-guards/importCase.guard.test.js`](server-test-guards/importCase.guard.test.js) | `server/test/common/` | Imports con las mayúsculas exactas del archivo y archivos registrados en git con las mayúsculas del disco ([DEC-031](../decisiones/DEC-031-mayusculas-nombres-archivo.md)) | `SOURCES` si cambia la estructura |
| [`server-test-guards/floatingPoint.guard.test.js`](server-test-guards/floatingPoint.guard.test.js) | `server/test/common/` | Sin `parseFloat`, `toNumber`, `Number`/`Math` sobre importes; redondeo solo en `money.utils.js` ([DEC-024](../decisiones/DEC-024-aritmetica-monetaria.md)) | `FINANCIAL` con el vocabulario del dominio; `ALLOWED` con motivo |
| [`server-test-guards/decisionReferences.guard.test.js`](server-test-guards/decisionReferences.guard.test.js) | `server/test/common/` | El código solo cita fichas DEC que existen y siguen aplicando ([`decisiones/`](../decisiones/README.md)) | Nada, si `engineering/decisiones/` está en la raíz |

## Agente

| Archivo | Va en el proyecto en | Qué hace |
| --- | --- | --- |
| [`agent/skills-lock.json`](agent/skills-lock.json) | Raíz | Registra las skills obligatorias (caveman y graphify) con su fuente y hash |
| [`agent/.graphifyignore`](agent/.graphifyignore) | Raíz | Deja fuera del grafo la documentación, logs y recursos estáticos |

Instalación: [`../README.md`](../README.md), "Requisitos".

## Guardianes que conviene escribir en el proyecto

No se incluyen porque dependen de código del proyecto, pero son parte del sistema ([`TESTING_STANDARD`](../standards/TESTING_STANDARD.md), "Tests guardianes"):

- **Arquitectura de transacciones**: recorre `server/src` y falla si aparece `mysql2`, `executeQuery`, `getConnection` o `prisma.$transaction` fuera de `transaction.service.js`.
- **Constantes contra migraciones**: `permissions.constants.js`, `status.constants.js` y los `UNIQUE` declarados por los módulos (`main.uniques.js`) coinciden con lo que declaran las migraciones y el seed.
- **Alcance** (si el sistema restringe datos por sede, proyecto o cliente): todo controller de las áreas con alcance pasa el alcance de la petición al service, incluidos los handlers de reporte.

## Requisitos

- Node 20 (los scripts usan solo módulos nativos).
- Jest en ESM (`--experimental-vm-modules`) para los guardianes.
- GitHub Actions con `ubuntu-latest` y un servicio `mysql:8.0`.
