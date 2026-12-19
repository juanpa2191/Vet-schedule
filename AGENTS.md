# AGENTS.md

Instrucciones para cualquier agente de IA que trabaje en este repositorio (Codex, Copilot, Cursor, OpenCode, Claude…).

**La fuente de verdad es [`engineering/`](engineering/README.md).** Este archivo solo apunta allí.

Requisitos: skills **graphify** (`Graphify-Labs/graphify`) y **caveman** (`JuliusBrussee/caveman`), más el CLI de graphify con sus hooks. Instalación en [`engineering/README.md`](engineering/README.md), "Requisitos".

Primera instalación del proyecto (requisitos de la máquina, clonar, conectar la BD, primer ingreso): [`README.md`](README.md), "Primera instalación".

Antes de cualquier cambio:

1. Leer [`engineering/README.md`](engineering/README.md).
2. Leer [`engineering/AGENT_WORKFLOW.md`](engineering/AGENT_WORKFLOW.md) y seguirlo: entender → descubrir → clasificar → analizar impacto → proponer → aprobación → implementar → verificar → revisar → documentar → reportar.
3. Leer los estándares que correspondan al cambio (`engineering/standards/`). Todo endpoint nuevo sigue [`engineering/standards/ENDPOINT_STANDARD.md`](engineering/standards/ENDPOINT_STANDARD.md), sin excepciones.
4. Leer los ADR y DEC del módulo (`engineering/adr/`, `engineering/decisiones/`).
5. Leer las invariantes que toca el cambio (`engineering/invariants/`).
6. Antes de crear una función, un hook o un componente, buscarlo en [`engineering/REUSE_CATALOG.md`](engineering/REUSE_CATALOG.md) y usar lo que exista; lo compartido nuevo se registra ahí.
7. Cuestionar el pedido antes de aceptarlo: si el problema es real, si ya existe algo, si hay una forma más simple, si choca con una regla (`AGENT_WORKFLOW`, paso 1).
8. Clasificar el cambio y analizar su impacto.
9. Proponer antes de implementar cuando corresponda, y esperar aprobación en cambios de BD, seguridad, arquitectura, workflows y dependencias.
10. Desglosar todo cambio que toque más de una capa en fichas pequeñas que otro agente, incluso un modelo más pequeño, pueda implementar sin leer la conversación ([`engineering/templates/TASK_BREAKDOWN.md`](engineering/templates/TASK_BREAKDOWN.md)). Si implementas una ficha: solo sus archivos, sin decidir lo que no dice; si no alcanza, para y reporta qué falta.
   Cada ficha la implementa un agente con sus tests unitarios; otro agente distinto la prueba funcionando en `npm run qa`; el orquestador revisa y reporta ([`engineering/AGENT_ORCHESTRATION.md`](engineering/AGENT_ORCHESTRATION.md)).
11. Verificar: `cd server && npm run lint && npm test`, `cd client && npm run lint && npm test && npm run build`, y prueba en vivo cuando aplica.
12. Actualizar la documentación de `engineering/` si el cambio lo requiere.

Nunca saltarse `engineering/`. Nunca inventar una convención cuando ya existe una. Si el pedido contradice una regla, decirlo antes de implementar.

Stack, comandos y variables de entorno: [`engineering/STACK.md`](engineering/STACK.md).
