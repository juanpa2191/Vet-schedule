# Sistema de ingeniería (plantilla reutilizable)

Esta carpeta es un **sistema de ingeniería listo para copiar** a un proyecto nuevo: cómo se decide, cómo se diseña, qué reglas no se rompen y cómo se verifica un cambio. Vale igual para personas y para agentes de IA (Claude Code, Copilot, Codex, Cursor, OpenCode…).

Sale de un proyecto real (React + Express + Prisma + MySQL) en el que estas reglas se endurecieron con incidentes reales. Aquí quedó **solo lo técnico**: el stack, el protocolo de trabajo, los estándares por capa, los patrones, los anti-patrones, las invariantes del sistema y las decisiones de arquitectura transversales (seguridad, auditoría, permisos, transacciones, idempotencia, CI). Las reglas de negocio del proyecto de origen **no** están.

## Requisitos: skills del agente

El sistema asume que el agente tiene instaladas estas dos skills. **Son obligatorias**: instalarlas es el primer paso al adoptar la plantilla.

| Skill | Fuente | Para qué |
| --- | --- | --- |
| **graphify** | `Graphify-Labs/graphify` | Grafo del código para ubicar símbolos y relaciones sin leer archivos enteros ([`AGENT_WORKFLOW`](AGENT_WORKFLOW.md), paso 2) |
| **caveman** | `JuliusBrussee/caveman` | Modo de respuesta breve (`/caveman`): menos texto y menos tokens, sin perder datos técnicos |

Instalación, desde la raíz del proyecto:

```bash
# 1. Skills del agente (quedan registradas en skills-lock.json, que se versiona)
npx skills add JuliusBrussee/caveman
npx skills add Graphify-Labs/graphify

# 2. CLI de graphify y hooks de git (los hooks son locales de cada clon: repetir en cada máquina)
python -m pip install "graphifyy[sql]"
graphify hook install
```

Alternativa: copiar [`tooling/agent/skills-lock.json`](tooling/agent/skills-lock.json) a la raíz y restaurar las skills desde el lock. Copiar también [`tooling/agent/.graphifyignore`](tooling/agent/.graphifyignore) a la raíz, para que el grafo indexe solo el código (`client/`, `server/`, `database/`) y no la documentación.

Verificar: `graphify --help` responde, y `/caveman` y `graphify` aparecen en la lista de skills del agente. Después del primer commit, el hook genera `graphify-out/`.

## Cómo usar esta plantilla en un proyecto nuevo

Esta carpeta ya está adoptada: vive dentro de la plantilla full-stack (`client/` con el diseño de Dandelion, `server/`, `database/`). Para un proyecto nuevo:

0. Instalar las skills y el CLI de graphify (sección anterior).
1. Copiar la carpeta completa de la plantilla con el nombre del proyecto (o subirla a un repositorio nuevo: `.gitignore` ya deja fuera `node_modules/`, `.env`, `client/dist/` y `server/logs/`).
2. Reemplazar los marcadores (buscar `<PROYECTO>`, `<área>`, `<módulo>`, `<pre>`):
   - `<PROYECTO>` en `CLAUDE.md`, `AGENTS.md` y `PROJECT_STATE.md`; `APP_NAME` en `server/.env.template` y `VITE_APP_NAME` en `client/.env.template`; `name` de los dos `package.json`; la base de `DATABASE_URL`.
   - En [`standards/MODULE_STANDARD.md`](standards/MODULE_STANDARD.md), "Dónde vive un módulo": registrar las áreas reales del proyecto.
   - En [`ARCHITECTURE.md`](ARCHITECTURE.md): integraciones (correo, almacenamiento, colas) que de verdad existan.
3. Revisar los ADR base ([`adr/`](adr/README.md)) y las fichas DEC base ([`decisiones/`](decisiones/README.md)): cada una está marcada **Base**. Se aceptan como punto de partida o se reemplazan con una ficha nueva; nunca se editan en silencio.
4. Empezar a llenar [`PROJECT_STATE.md`](PROJECT_STATE.md), [`debt/TECHNICAL_DEBT.md`](debt/TECHNICAL_DEBT.md) e [`invariants/DOMAIN_INVARIANTS.md`](invariants/DOMAIN_INVARIANTS.md) con lo del dominio.
5. Licencia de Dandelion Pro: cada proyecto necesita la suya, o reemplaza los recursos de `client/public/images/` ([DEC-038](decisiones/DEC-038-dandelion-base-visual.md)).
6. Arrancar: `README.md` de la raíz, "Primera instalación" (requisitos de la máquina y pasos).

## Qué leer y cuándo

Carga progresiva: no hace falta leer todo en cada tarea.

| Siempre | Según el tipo de cambio |
| --- | --- |
| Este README | Módulo nuevo → [`standards/MODULE_STANDARD.md`](standards/MODULE_STANDARD.md) para clasificarlo |
| [`AGENT_WORKFLOW.md`](AGENT_WORKFLOW.md) | CRUD / catálogo → [`standards/CRUD_STANDARD.md`](standards/CRUD_STANDARD.md) + [`patterns/SIMPLE_CRUD.md`](patterns/SIMPLE_CRUD.md) o [`COMPLEX_CRUD.md`](patterns/COMPLEX_CRUD.md) |
| [`STACK.md`](STACK.md) (la primera vez) | Entidad con estados → [`standards/WORKFLOW_STANDARD.md`](standards/WORKFLOW_STANDARD.md) + [`patterns/STATE_MACHINE.md`](patterns/STATE_MACHINE.md) |
| | Endpoint nuevo o modificado → [`standards/ENDPOINT_STANDARD.md`](standards/ENDPOINT_STANDARD.md) (**obligatorio**) |
| | Cambio de BD → [`standards/DATABASE_STANDARD.md`](standards/DATABASE_STANDARD.md) |
| | Pantalla → [`standards/FRONTEND_STANDARD.md`](standards/FRONTEND_STANDARD.md) + [`standards/DESIGN_SYSTEM.md`](standards/DESIGN_SYSTEM.md) |
| | CI, dependencias, lint → [`standards/CI_STANDARD.md`](standards/CI_STANDARD.md) |
| | Cualquier cambio → las invariantes que toque, en [`invariants/`](invariants/README.md), y los ADR del módulo |

## Mapa de la carpeta

| Carpeta / archivo | Qué contiene |
| --- | --- |
| [`STACK.md`](STACK.md) | Lenguajes, frameworks, versiones, estructura de carpetas, comandos y variables de entorno |
| [`AGENT_WORKFLOW.md`](AGENT_WORKFLOW.md) | Protocolo obligatorio de trabajo: entender → … → reportar |
| [`REUSE_CATALOG.md`](REUSE_CATALOG.md) | Funciones, hooks y componentes compartidos que ya existen y cómo se usan; se consulta antes de crear uno |
| [`AGENT_ORCHESTRATION.md`](AGENT_ORCHESTRATION.md) | Reparto de un cambio desglosado: orquestador, implementadores (tests unitarios) y verificador funcional (`npm run qa`) |
| [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md) | Principios y orden de prioridades |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Arquitectura de referencia: piezas, camino de una petición, servicios transversales |
| [`PROJECT_STATE.md`](PROJECT_STATE.md) | Qué está hecho, qué falta, qué está pendiente de decidir |
| [`standards/`](standards/README.md) | Reglas obligatorias por capa |
| [`patterns/`](patterns/README.md) | Cómo se resuelve cada tipo de problema |
| [`anti-patterns/`](anti-patterns/README.md) | Lo que no se hace, con el incidente que lo motivó |
| [`invariants/`](invariants/README.md) | Reglas que siempre deben ser verdad |
| [`adr/`](adr/README.md) | Decisiones de arquitectura: las base (seguridad, auditoría, permisos, integridad) y una por módulo, con el desglose y los reportes de cada cambio en su carpeta |
| [`decisiones/`](decisiones/README.md) | Fichas cortas de reglas técnicas ya decididas (DEC-NNN) |
| [`templates/`](templates/) | Plantillas para specs, propuestas, desglose en tareas, ADR y decisiones |
| [`debt/`](debt/README.md) | Lista única de deuda técnica |
| [`tooling/`](tooling/README.md) | Originales del CI, scripts y tests guardianes (ya instalados en `.github/` y `server/test/common/`) |

**ADR frente a DEC:** un ADR explica una decisión de arquitectura con alternativas y consecuencias; una ficha DEC registra en pocas líneas una regla ya implementada, y enlaza al ADR del que sale.

## Precedencia

Cuando dos fuentes chocan, gana la de arriba:

```text
Invariantes y reglas de engineering/
        ↓
Estándar específico del área
        ↓
ADR y DEC aplicables
        ↓
Patrones existentes en el código
        ↓
Pedido del usuario
        ↓
Preferencia del agente
```

Un pedido que contradice una regla se señala **antes** de implementar (ver "Approval gate" en [`AGENT_WORKFLOW.md`](AGENT_WORKFLOW.md)). No se resuelve en silencio para ninguno de los dos lados.

## Qué es portable

| Parte | Portable a otro stack | Comentario |
| --- | --- | --- |
| Protocolo, principios, precedencia, plantillas, ADR/DEC | Sí, sin cambios | No dependen del lenguaje |
| Invariantes de sistema, seguridad y datos | Sí, cambiando los nombres de los mecanismos | La regla vale; el archivo que la hace cumplir cambia |
| Estándares de endpoint, API, BD, errores, workflow | Las reglas sí; los fragmentos de código no | Reescribir los ejemplos al framework nuevo |
| Frontend y sistema de diseño | Solo con React + MUI | Con otro framework, conservar reglas (permisos en UI, idempotencia, estados de pantalla, accesibilidad) |
| Tooling | GitHub Actions + Node | Adaptar comandos |

## Mantenimiento

- Un documento existe porque resuelve una necesidad real. Si una sección no aplica, lo dice y explica por qué.
- Una regla vive en **un** lugar. Los demás enlazan.
- Si el código se aparta de una regla, no se corrige todo el proyecto de golpe: se registra en [`debt/TECHNICAL_DEBT.md`](debt/TECHNICAL_DEBT.md) (ver "Deriva" en [`AGENT_WORKFLOW.md`](AGENT_WORKFLOW.md)).
- Toda afirmación sobre el estado del sistema se marca como **CONFIRMADO** (verificado en código o BD), **INFERIDO**, **DESCONOCIDO** o **REQUIERE DECISIÓN** cuando no es obvio cuál es.
- Los documentos de `docs/` (backlog, specs en borrador, prompts) no son reglas.
