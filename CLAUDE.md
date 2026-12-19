# CLAUDE.md

Punto de entrada para Claude Code. **No reemplaza a [`engineering/`](engineering/README.md): apunta a él.** Las reglas del proyecto viven allí.

## Requisitos del agente

Skills obligatorias: **graphify** (`Graphify-Labs/graphify`) y **caveman** (`JuliusBrussee/caveman`), registradas en `skills-lock.json`. Además, el CLI de graphify (`python -m pip install "graphifyy[sql]"`) y sus hooks (`graphify hook install`, en cada clon). Si faltan, instalarlas antes de trabajar: ver [`engineering/README.md`](engineering/README.md), "Requisitos".

## Antes de modificar el proyecto

1. Leer [`engineering/README.md`](engineering/README.md) y [`engineering/AGENT_WORKFLOW.md`](engineering/AGENT_WORKFLOW.md), y seguir el protocolo.
2. Según el cambio, cargar solo lo relevante: el estándar del área (`engineering/standards/`), el patrón (`engineering/patterns/`), los ADR y DEC del módulo, y las invariantes que toca.
3. Todo endpoint o service nuevo sigue [`engineering/standards/ENDPOINT_STANDARD.md`](engineering/standards/ENDPOINT_STANDARD.md). Es obligatorio.
4. Antes de un módulo nuevo: [`engineering/standards/MODULE_STANDARD.md`](engineering/standards/MODULE_STANDARD.md) para clasificarlo, y [`engineering/PROJECT_STATE.md`](engineering/PROJECT_STATE.md) para las decisiones pendientes que lo bloquean.
5. Módulo de referencia para copiar la forma: `security/profiles` (servidor y cliente). Antes de crear una función, un hook o un componente, buscarlo en [`engineering/REUSE_CATALOG.md`](engineering/REUSE_CATALOG.md); lo compartido nuevo se registra ahí.
6. **Cuestionar el pedido** antes de aceptarlo: si el problema es real, si ya existe algo, si hay una forma más simple, si choca con una regla ([`AGENT_WORKFLOW`](engineering/AGENT_WORKFLOW.md), paso 1).
7. **Desglosar** todo cambio que toque más de una capa en fichas pequeñas que otro agente, incluso un modelo más pequeño, pueda implementar sin leer la conversación ([`templates/TASK_BREAKDOWN.md`](engineering/templates/TASK_BREAKDOWN.md); paso 5, "Desglose en tareas"). Las decisiones las toma quien planifica, no quien implementa.
8. **Orquestar** el cambio desglosado ([`engineering/AGENT_ORCHESTRATION.md`](engineering/AGENT_ORCHESTRATION.md)): la sesión principal es el orquestador; cada ficha la implementa el subagente `implementador` (código + tests unitarios) y el resultado integrado lo prueba el subagente `verificador-funcional` en `npm run qa`. Las correcciones vuelven al implementador; no se reporta éxito al usuario sin las dos evidencias.

## Contexto que se carga en cada sesión

Estos archivos se importan siempre: el protocolo no depende de que el agente decida leerlo. El resto de `engineering/` se carga según el tipo de cambio.

@engineering/README.md
@engineering/AGENT_WORKFLOW.md
@engineering/PROJECT_STATE.md

## Resumen del repositorio

`veterinaria`: app web de historia clínica veterinaria (propietarios, mascotas, consulta, vacunación, fórmula médica y agenda), construida sobre la plantilla full-stack (login, usuarios, perfiles y permisos). Alcance v1 y plan: [`docs/plan-v1.md`](docs/plan-v1.md).

- `client/` — React 19 + Vite 7, MUI 7 con el diseño de Dandelion Pro (DEC-038), react-router 7, axios.
- `server/` — Express 4 (ESM), Prisma 7 sobre MySQL, JWT en cookies httpOnly con sesión en BD.
- `database/` — `bdtemplate.sql` (schema base congelado) y `migrations/` numeradas.
- `engineering/` — sistema de ingeniería: protocolo, estándares, patrones, anti-patrones, invariantes, ADR, decisiones, plantillas y deuda.
- `docs/` — backlog y specs en borrador. No son reglas.

Stack, comandos y variables de entorno: [`engineering/STACK.md`](engineering/STACK.md).

## Configuración de entorno

Primera instalación (requisitos de la máquina, clonar, conectar la BD, primer ingreso): [`README.md`](README.md), "Primera instalación". Lo que no se versiona está en `.gitignore` y se genera solo.

En desarrollo no hay pasos manuales de BD ([DEC-037](engineering/decisiones/DEC-037-aprovisionamiento-automatico-desarrollo.md)): `server/.env` se crea solo en el primer `npm run dev` y el servidor crea la base, aplica `bdtemplate.sql` y las migraciones, y siembra el administrador. Solo se ajusta `DATABASE_URL`. El cliente no necesita `.env`.

## Verificar un cambio

`cd server && npm run lint && npm test` · `cd client && npm run lint && npm test && npm run build` · prueba en vivo con los dos arrancados (o en `npm run qa`, con BD y puertos aparte).
