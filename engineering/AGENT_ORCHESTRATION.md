# Orquestación de agentes

Cómo se reparte un cambio desglosado ([`AGENT_WORKFLOW`](AGENT_WORKFLOW.md), paso 5, "Desglose en tareas") entre varios agentes: uno que orquesta, varios que implementan y otro distinto que prueba el resultado funcionando. Aplica a todo cambio que se desglosa; un cambio trivial no pasa por aquí.

## Principio

**Quien escribe el código no lo da por bueno.** El que implementa prueba su unidad (tests unitarios); otro agente, que no participó en la implementación, prueba el comportamiento con el sistema corriendo; y el orquestador decide con las dos evidencias. Nadie se aprueba a sí mismo.

## Roles

| Rol | Quién | Hace | No hace |
| --- | --- | --- | --- |
| **Orquestador** | La sesión principal (modelo grande) o una persona | Cuestiona el pedido, propone, obtiene la aprobación, desglosa en fichas, reparte, revisa cada entrega, decide correcciones y reporta al usuario | Implementar fichas él mismo cuando hay agentes para eso; saltarse la prueba funcional |
| **Implementador** | Un agente por ficha (puede ser un modelo pequeño) | Implementa **solo** su ficha, escribe sus tests unitarios, corre lint y tests, entrega su reporte. En el cliente, reutiliza `ui-component/` antes de crear y sigue `FRONTEND_STANDARD` y `DESIGN_SYSTEM` | Decidir lo que la ficha no dice; tocar archivos fuera de la ficha; probar contra la BD de desarrollo |
| **Verificador funcional** | Un agente distinto de los implementadores | Levanta el entorno de QA, ejecuta los escenarios funcionales con el sistema corriendo, entrega evidencia | Modificar código de `client/`, `server/` o `database/`; corregir lo que falla; dar por buena una ficha sin evidencia |

En Claude Code, los dos agentes subordinados están definidos en [`.claude/agents/`](../.claude/agents/): `implementador` y `verificador-funcional`, cada uno con su modelo y sus herramientas.

## Flujo

```text
Usuario ─► ORQUESTADOR: cuestionar → proponer → aprobación → desglose en fichas
                │
                ▼  (una ficha por agente; en paralelo solo si no comparten archivos)
           IMPLEMENTADOR: código + tests unitarios + lint/test ─► reporte de implementación
                │
                ▼
           ORQUESTADOR: revisa la ficha contra sus criterios (AGENT_WORKFLOW, paso 9)
                │      ├── BLOQUEADA (faltaba información) → completa la ficha y la reasigna
                │      └── no cumple → ficha de corrección → IMPLEMENTADOR
                ▼  (cuando el conjunto de fichas tiene comportamiento observable)
           VERIFICADOR FUNCIONAL: npm run qa → escenarios → reporte con evidencia
                │      └── falla → ORQUESTADOR: ficha de corrección → IMPLEMENTADOR → se repite la prueba
                ▼
           ORQUESTADOR: revisión final → documentar → reportar al usuario (AGENT_WORKFLOW, pasos 10 y 11)
```

### Reglas del ciclo

1. **Aprobación antes de repartir.** El paso 6 de [`AGENT_WORKFLOW`](AGENT_WORKFLOW.md) se cumple antes de lanzar el primer implementador. Los agentes subordinados no piden ni dan aprobaciones.
2. **Una ficha por implementador.** El implementador recibe la ficha completa en su encargo; no recibe la conversación con el usuario.
3. **Paralelo solo sin archivos compartidos.** Dos fichas que tocan el mismo archivo van en serie. En paralelo, cada implementador trabaja en su propio worktree de git y el orquestador integra.
4. **La prueba funcional se hace sobre lo integrado,** no ficha por ficha: cuando las fichas de una funcionalidad completa (BD + servidor + cliente) están terminadas y revisadas. Una ficha que por sí sola cambia comportamiento observable (un bug, un endpoint) se prueba sola.
5. **El verificador recibe criterios, no explicaciones.** Recibe los criterios de aceptación y los escenarios funcionales de las fichas, no el razonamiento del implementador: prueba lo que se pidió, no lo que se hizo.
6. **Tope de correcciones.** Si una misma ficha falla tres veces (en revisión o en la prueba funcional), el orquestador deja de reintentar y lo lleva al usuario con lo aprendido. Suele significar que la ficha está mal planteada.
7. **Una falla funcional se corrige con un test.** La ficha de corrección pide primero el test unitario que reproduce la falla ([`TESTING_STANDARD`](standards/TESTING_STANDARD.md), regla 7).
8. **El orquestador no reporta éxito sin las dos evidencias:** el reporte del implementador con lint y tests en verde, y el reporte funcional aprobado.
9. **El orquestador no prueba.** Las pruebas funcionales las hace siempre el subagente `verificador-funcional` (modelo `sonnet`), nunca la sesión principal. El orquestador tampoco vuelve a correr lint, tests ni build que el implementador ya entregó en verde (eso lo repite el CI). Lee las respuestas cortas de los subagentes y solo abre el reporte completo o el código cuando algo falló o el cambio toca seguridad, permisos o transacciones. Para repetir una corrida después de una corrección se lanza de nuevo el verificador, que puede reusar los scripts de su `qa-N.md` anterior.

## Pruebas unitarias (implementador)

Las que pide [`TESTING_STANDARD`](standards/TESTING_STANDARD.md) para lo que la ficha toca: caso feliz, error de negocio y el caso de seguridad que aplique por endpoint; lo que pide [`CRUD_STANDARD`](standards/CRUD_STANDARD.md) o [`WORKFLOW_STANDARD`](standards/WORKFLOW_STANDARD.md) según la clase. La ficha nombra los archivos de test que se crean. Entrega con `cd server && npm run lint && npm test` (y `cd client && npm run lint && npm run build` si tocó el cliente) en verde.

## Pruebas funcionales (verificador)

### Entorno de pruebas funcionales

```bash
npm run qa      # desde la raíz
```

Levanta servidor y cliente contra una **BD aparte** (`<bd de desarrollo>_qa`, creada y sembrada sola) en otros puertos: API en `http://localhost:4002/api`, cliente en `http://localhost:3002`. No toca la BD de desarrollo ni los puertos 3001/4001, así que puede correr al mismo tiempo que `npm run dev`. Usuario: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` de `server/.env`. Las migraciones nuevas se aplican solas al arrancar.

- Los datos que crea el verificador llevan un prefijo único de la corrida (`QA-<fecha-hora>`), para no chocar con corridas anteriores.
- Nunca contra la BD de desarrollo ni de producción.
- Los scripts de prueba que escriba el verificador no se agregan a `client/`, `server/` ni `database/`: van con su reporte.

### Escenarios mínimos

Por cada criterio de aceptación de las fichas, más los que apliquen:

| Escenario | Cómo |
| --- | --- |
| Caso válido | La operación con datos correctos responde y deja el registro como se espera (se vuelve a leer) |
| Caso inválido | Datos que deben rechazarse: código HTTP y mensaje esperados, sin cambios en los datos |
| Sin permiso | Un usuario con un perfil que no tiene el permiso (el verificador lo crea): 403, y la opción no aparece en el menú ni en la pantalla |
| Id ajeno o inexistente | 404 o 403, nunca datos de otro registro |
| Reintento | La misma petición con el mismo `Idempotency-Key`: un solo registro ([DEC-016](decisiones/DEC-016-idempotencia-por-clave.md)) |
| Concurrencia (si la ficha bloquea) | Dos peticiones simultáneas sobre el mismo registro: una gana, la otra recibe el error esperado |
| Pantalla (si hay cliente) | El flujo en el navegador en `http://localhost:3002`, **primero a 360 y 390 px** y después a 768 y 1440 px ([DEC-040](decisiones/DEC-040-movil-primero.md)); si el verificador no tiene navegador, la API que usa la pantalla, y el reporte lo dice |
| Auditoría | La operación dejó su fila en `tbl_audit_log` |

## Dónde se guarda cada cambio: el ADR de su módulo

Las fichas y los reportes viven en el repositorio, no en la conversación, para que cualquier agente retome el trabajo. Se guardan junto al **ADR del módulo** en [`adr/`](adr/README.md), "ADR por módulo":

```text
engineering/adr/
├── 0005-<módulo>.md                    decisiones del módulo (ADR)
└── 0005-<módulo>/
    └── <AAAA-MM-DD>-<cambio>/          una carpeta por cambio desglosado
        ├── desglose.md                 fichas, orden y dependencias (templates/TASK_BREAKDOWN.md)
        ├── NN-implementacion.md        reporte de cada implementador (NN = número de ficha)
        └── qa-N.md                     reporte de cada corrida funcional, con sus scripts al final
```

- **Módulo nuevo:** el orquestador crea su ADR (`Propuesto`) con las decisiones de la propuesta aprobada, lo pasa a `Aceptado` al aprobarse, y crea la carpeta del primer cambio.
- **Cambio en un módulo que ya tiene ADR:** carpeta nueva dentro de la del ADR. Si el cambio altera una decisión del ADR, se anota con fecha en el ADR o, si la cambia de fondo, se escribe uno que lo reemplaza ([`adr/README`](adr/README.md), "Reglas").
- **Cambio en varios módulos:** va en el ADR del módulo que inicia la operación, y el desglose enlaza los ADR de los demás.
- **Cambio transversal** (`common/`, seguridad, CI): va en el ADR base que toca (por ejemplo `0003-autorizacion-permisos/`). Si ninguno aplica, es una decisión de arquitectura nueva y lleva su propio ADR.
- El ADR lista sus cambios en la sección "Cambios", con su estado, y enlaza cada carpeta.
- Al terminar un cambio (QA aprobado), el orquestador lo marca `Terminado` en esa sección, y lo que quedó vigente pasa a `PROJECT_STATE.md`, la deuda o una ficha DEC ([`AGENT_WORKFLOW`](AGENT_WORKFLOW.md), paso 10).

## Formato de los reportes

### Reporte de implementación

```text
Ficha                 NN — título
Estado                COMPLETADA · BLOQUEADA (falta: …) · FALLIDA (por qué)
Archivos              creados y modificados (deben coincidir con la ficha)
Tests unitarios       archivos agregados y casos que cubren
Verificación          comandos corridos y resultado (lint, tests, build)
Desvíos               cualquier cosa distinta de la ficha, con el motivo (idealmente ninguno)
Componentes           (si tocó el cliente) reutilizados de ui-component/ · nuevos y por qué no servía uno existente
Diseño                (si tocó el cliente) lista "Antes de entregar una pantalla" de DESIGN_SYSTEM: ✅ / ❌ / no revisado y por qué
```

### Reporte funcional

```text
Corrida               qa-N · fichas cubiertas
Entorno               npm run qa · BD · prefijo de datos usado
Resultado             APROBADO · RECHAZADO
Escenarios            uno por fila: escenario · pasos · esperado · obtenido · ✅/❌
Evidencia             peticiones y respuestas (código y cuerpo relevante), consultas de verificación
Fallas                para cada ❌: cómo reproducirla en pasos exactos
Scripts               los usados, para repetir la corrida
```

## Relación con el protocolo

Este documento detalla los pasos 7 a 9 de [`AGENT_WORKFLOW`](AGENT_WORKFLOW.md) cuando hay varios agentes. Todo lo demás del protocolo (cuestionar, proponer, approval gate, documentar, reportar) sigue igual y lo hace el orquestador.
