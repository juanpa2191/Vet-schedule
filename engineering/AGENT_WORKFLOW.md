# Protocolo de trabajo

Obligatorio para cualquier persona o agente que cambie este repositorio. Que el usuario diga "hazlo" define **qué** se quiere lograr; este protocolo define **cómo** se hace aquí. No se salta.

```text
ENTENDER → DESCUBRIR → CLASIFICAR → ANALIZAR IMPACTO → PROPONER
    → APPROVAL GATE → IMPLEMENTAR → VERIFICAR → REVISAR → DOCUMENTAR → REPORTAR
```

La continuidad vive en el repositorio, no en la memoria de una conversación. Cada tarea empieza como si fuera la primera: se lee lo que aplica de `engineering/`.

## 1. Entender

Determinar objetivo, alcance, resultado esperado, restricciones y criterio de aceptación. Si el pedido es ambiguo en algo que cambia la solución, se pregunta; no se inventa.

### Cuestionar el pedido

Un pedido no se acepta tal como llega solo porque es un pedido. Antes de diseñar, quien recibe la tarea se pregunta, y le dice a quien pidió lo que encuentre:

- **¿El problema es real y es este?** A veces se pide una solución ("agregar un campo") cuando el problema es otro ("no se puede filtrar por X"). Se busca el objetivo detrás del pedido.
- **¿Ya existe?** Un módulo, un componente, un permiso o una regla que ya lo resuelve, o lo resuelve casi.
- **¿Hay una forma más simple** de lograr lo mismo, con menos código, menos tablas o sin dependencia nueva?
- **¿Choca con una regla** de `engineering/`, una invariante o un ADR? Se señala antes de implementar (paso 6).
- **¿Qué falta definir?** Casos borde, permisos, qué pasa con los datos existentes, quién lo usa.
- **¿Cuál es el costo de mantenerlo?** Un cambio chico hoy puede ser una excepción que todos arrastran.

Se cuestiona con argumentos y alternativas concretas, no por oponerse. Si el pedido resiste las preguntas, se sigue con él. Si quien pidió confirma su decisión después de escuchar las dudas, se implementa lo que decidió (salvo que contradiga una regla, que va al paso 6). En un cambio trivial basta con una línea; no se convierte cada texto en un debate.

## 2. Descubrir

Antes de escribir nada:

- Leer [`README.md`](README.md) y los documentos que correspondan al tipo de cambio (tabla "Qué leer y cuándo").
- Leer los ADR y DEC del módulo, y las [invariantes](invariants/README.md) que toca.
- **Buscar una implementación parecida que ya exista** y seguirla. Los módulos de referencia del proyecto se registran en [`standards/CRUD_STANDARD.md`](standards/CRUD_STANDARD.md) (al empezar, los de seguridad: `security/profiles` y `security/users`).
- Verificar en el código cualquier nombre de archivo, tabla, permiso o función antes de usarlo. Los documentos pueden estar desactualizados; el código manda.
- **Antes de escribir una función, un hook o un componente, buscarlo en [`REUSE_CATALOG.md`](REUSE_CATALOG.md)** (por lo que hace: "fecha", "moneda", "filtro", "diálogo"). Si existe, se usa como dice el catálogo; si hay algo parecido, se propone extenderlo; si se crea algo compartido nuevo, se registra en el catálogo en el mismo cambio.

Regla: **reutilizar un patrón existente antes de crear uno nuevo.**

### Rutas y carpetas: solo las que existen

**Prohibido inventar estructura.** Toda ruta nueva se arma dentro de la estructura registrada en [`MODULE_STANDARD`](standards/MODULE_STANDARD.md) ("Dónde vive un módulo"):

| Qué | Solo se permite | Ejemplos de lo que **no** se crea |
| --- | --- | --- |
| Área del servidor y prefijo de URL | Las áreas registradas → `/api/<área>/…` | Un prefijo nuevo "porque suena bien" (`/api/masters/`, `/api/management/`) |
| Pantallas del cliente | `client/src/views/<área>/<módulo>/` | `client/src/pages/`, `client/src/screens/` |
| Rutas del cliente | `client/src/routes/MainRoutes.jsx` | `client/src/routes.js` |
| API del cliente | `client/src/api/requests/<módulo>Api.js` | `client/src/services/<módulo>.js`, axios en el componente |
| Nombre de un módulo | camelCase en inglés (`identityDocuments`) | `identity-documents`, `identity_documents`, nombres en español |

- Si una tarea parece necesitar un área, una carpeta de primer nivel o un prefijo de URL nuevo: **parar y proponerlo como decisión** (paso 6). No se crea en silencio.
- Una guía o plantilla de **otro proyecto** no es referencia aunque se parezca: sus rutas y convenciones no existen aquí.
- Antes de proponer una ruta, verificar que su carpeta padre existe.
- **Archivo nuevo: nombre con la convención de sus vecinos e import con las mismas mayúsculas** ([DEC-031](decisiones/DEC-031-mayusculas-nombres-archivo.md)). Windows no distingue mayúsculas y Linux sí (CI y servidor): un error así solo aparece en el build de Linux o en el test guardián. Para cambiar solo las mayúsculas, `git mv` en dos pasos.

### Navegar el código sin llenar el contexto

La skill **graphify** es obligatoria ([`README`](README.md), "Requisitos"). Su grafo del código, en `graphify-out/`, se consulta **antes** de hacer grep o leer archivos enteros:

| Necesito | Comando |
| --- | --- |
| Qué es un símbolo, dónde está, qué llama | `graphify explain "deleteProfile()"` |
| Cómo se conectan dos piezas | `graphify path "saveUser()" "writeAudit()"` |
| Contexto de un tema con tope de tokens | `graphify query "withLockedTransaction" --budget 1500` |

- Consultar por **nombre de símbolo en inglés**, como está en el código.
- El grafo sirve para **ubicar**; el código que se va a modificar se lee igual antes de editarlo.
- El grafo refleja el último commit. Lo no commiteado se ve con `git status` / `git diff`.
- El agente no regenera el grafo (`graphify update`): lo hace el hook `post-commit` (y `post-checkout`), con lo aprobado. Después de cada commit, `graph.json` y `graph.html` quedan modificados y entran en el commit siguiente: es esperado.
- Si el comando `graphify` no existe en la máquina, se instala como dice el README antes de seguir.

### Respuestas breves

Con la skill **caveman** activa (`/caveman`), el agente responde en modo breve: sin relleno, con todos los datos técnicos. Se desactiva con "stop caveman" o "normal mode". Los documentos de `engineering/` y lo que se escribe para otras personas (PR, propuestas, ADR) se redactan completos, en modo normal.

## 3. Clasificar

| Clase | Qué es | Dónde seguir |
| --- | --- | --- |
| CRUD simple (nivel 1) | Catálogo con pocas reglas | [`CRUD_STANDARD`](standards/CRUD_STANDARD.md), [`SIMPLE_CRUD`](patterns/SIMPLE_CRUD.md) |
| CRUD complejo (nivel 2) | CRUD con hijos, dependencias o reglas propias | [`CRUD_STANDARD`](standards/CRUD_STANDARD.md), [`COMPLEX_CRUD`](patterns/COMPLEX_CRUD.md) |
| Workflow (nivel 3) | Entidad con ciclo de vida y estados | [`WORKFLOW_STANDARD`](standards/WORKFLOW_STANDARD.md), [`STATE_MACHINE`](patterns/STATE_MACHINE.md) |
| Operación entre módulos (nivel 4) | Una operación que cambia varios agregados o saldos | [`TRANSACTIONAL_WORKFLOW`](patterns/TRANSACTIONAL_WORKFLOW.md), [`CROSS_MODULE_OPERATION`](patterns/CROSS_MODULE_OPERATION.md) |
| Bug | Comportamiento distinto del esperado | Test que lo reproduce primero |
| Refactor | Mismo comportamiento, otra estructura | Tests verdes antes y después |
| Cambio de BD, seguridad, arquitectura o infraestructura | — | Aprobación explícita (ver 6) |

Los niveles 1–4 y cómo decidir entre ellos están en [`MODULE_STANDARD`](standards/MODULE_STANDARD.md). La clase sale del dominio, no del nombre del pedido: "agregar facturas" o "agregar pedidos" casi nunca es un CRUD.

## 4. Analizar impacto

Revisar como mínimo, y decir explícitamente cuáles no aplican:

```text
BD · API · backend · frontend · autenticación · autorización (permisos) · reglas de negocio
transacciones y bloqueos · idempotencia · auditoría · integraciones · tests · infraestructura
```

Si el proyecto es (o no es) multi-tenant, se dice aquí una vez. Un cambio que parece chico puede tocar permisos, bitácora o el orden de bloqueo: revisarlo, no suponerlo.

## 5. Proponer

Para cualquier cambio que no sea trivial, antes de implementar:

```text
Problema · comportamiento actual · comportamiento deseado · clasificación
módulos y archivos afectados · impacto en BD / API / frontend / seguridad
alternativas · implementación recomendada · riesgos · tests · documentación a actualizar
```

Si el cambio trae un **listado nuevo** o cambia sus columnas, **siempre se le pregunta al usuario** qué campos quedan visibles en el teléfono y cuáles van en el detalle, con una recomendación, y se espera su respuesta antes de construir ([DEC-053](decisiones/DEC-053-campos-visibles-en-movil.md)).

La plantilla está en [`templates/CHANGE_PROPOSAL.md`](templates/CHANGE_PROPOSAL.md).

### Desglose en tareas

Todo cambio que toque más de una capa o más de un par de archivos se parte en tareas pequeñas **antes** de implementar, con [`templates/TASK_BREAKDOWN.md`](templates/TASK_BREAKDOWN.md). El objetivo es que cada tarea la pueda implementar otro agente, incluso un modelo más pequeño, sin haber leído la conversación ni decidir nada por su cuenta.

Reparto de responsabilidades:

| Quien planifica (modelo grande o persona) | Quien implementa una tarea (puede ser un modelo pequeño) |
| --- | --- |
| Cuestiona el pedido, clasifica, analiza impacto y propone (pasos 1–5) | Lee **solo** su ficha y los documentos que la ficha enlaza |
| Toma todas las decisiones: nombres, tablas, permisos, mensajes, rutas | No decide arquitectura, nombres, permisos ni reglas de negocio |
| Escribe las fichas y el orden entre ellas | Toca solo los archivos de su ficha |
| Revisa cada tarea terminada contra sus criterios (paso 9) | Corre la verificación de la ficha y reporta el resultado |
| | Si la ficha no alcanza, **para y reporta qué falta**; no lo inventa |

Cómo se parte:

- **Una tarea, un resultado verificable.** Al terminarla, el proyecto compila, el lint y los tests pasan. Nada de "deja esto a medias para la siguiente".
- **Tamaño, con límites concretos.** Una ficha que pasa cualquiera de estos se parte de nuevo:

  | Límite | Máximo por ficha |
  | --- | --- |
  | Archivos de producción que crea o modifica (sin contar sus tests) | **3** |
  | Líneas nuevas de producción, aproximadas | **150** |
  | Responsabilidades | **1**: una operación del servidor o una pieza de pantalla, nunca "el service completo" o "el módulo" |
  | Extensión de la ficha | Una página |

  Las líneas que agrega una línea de registro (montar la ruta en `main.routes.js`, registrar el `*.uniques.js`) no cuentan como archivo aparte.
- **El service se parte por operación,** cada parte con sus tests: (1) listar y consultar; (2) crear y editar (transacción, idempotencia, bitácora); (3) eliminar y cambiar estado (bloqueo, validar que no esté en uso). Un workflow, una ficha por transición. Ejemplo: un catálogo como `security/profiles` queda en unas 9–10 fichas.
- **Orden por dependencias:** BD (migración, `db pull`) → constantes y seed (permisos, `UNIQUE`) → servidor (service, validación, controller, rutas, tests) → cliente (API, pantalla, ruta) → documentación. Las tareas sin dependencia entre sí se pueden hacer en paralelo.
- **Datos concretos en la ficha:** el nombre exacto de la tabla, las columnas, el `per_id` y el `per_key`, los textos de los mensajes, la ruta del archivo de referencia que se copia. Lo que la ficha no dice, quien implementa no lo inventa.
- **Reglas enlazadas, no resumidas:** la ficha enlaza el estándar, la DEC y la invariante exactos que aplican, en lugar de "seguir engineering/".

Un cambio trivial (un texto, un bug de una línea) no se desglosa.

Cómo se reparten las fichas entre agentes, quién escribe los tests unitarios, quién hace las pruebas funcionales y cómo vuelve todo al orquestador: [`AGENT_ORCHESTRATION.md`](AGENT_ORCHESTRATION.md).

## 6. Approval gate

- **Falta información que cambia la solución** → parar y preguntar. No rellenar requisitos en silencio.
- **Cambio chico, local y de bajo riesgo** (un texto, un bug acotado con test, un comentario) → se puede proponer e implementar en el mismo paso.
- **Requiere aprobación explícita:** cambios de BD, de seguridad o permisos, de arquitectura, workflows, operaciones entre módulos, borrar o mover archivos, **crear un área, una carpeta de primer nivel o un prefijo de URL que no existe**, agregar una dependencia, y cualquier cosa que contradiga una regla de `engineering/`.
- Si durante la implementación aparece una decisión de arquitectura nueva: parar, documentarla, preguntar si hace falta, y recién entonces seguir.

## 7. Implementar

Seguir los estándares y el patrón existente. Si el cambio se desglosó, se implementa **una ficha a la vez**, en el orden del desglose, y cada una termina verificada antes de empezar la siguiente. No duplicar lógica, no crear abstracciones que el caso no pide, no tocar código no relacionado. La complejidad técnica sigue a la del dominio: un catálogo sigue siendo simple y un workflow tiene la estructura que sus reglas necesitan.

## 8. Verificar

"Compila" no es "terminado".

| Qué | Cómo |
| --- | --- |
| Tests del servidor | `cd server && npm test` (Jest, unitarios con mocks). Ver [`TESTING_STANDARD`](standards/TESTING_STANDARD.md) |
| Lint del servidor | `cd server && npm run lint` |
| Lint del cliente | `cd client && npm run lint` |
| Tests del cliente | `cd client && npm test` (Vitest + Testing Library). Ver [`TESTING_STANDARD`](standards/TESTING_STANDARD.md), "Cliente" |
| Build del cliente | `cd client && npm run build` |
| CI | Lo anterior corre en cada push y PR a las ramas principales ([`CI_STANDARD`](standards/CI_STANDARD.md)). Una dependencia nueva se agrega con `npm install` y se versiona su `package-lock.json` |
| Migración | Aplicada contra la BD de desarrollo y `npx prisma db pull` en `server/` |
| Comportamiento | Probado en vivo: caso válido, caso inválido y el intento de abuso que aplique (id ajeno, permiso faltante). Con varios agentes, lo prueba el verificador funcional en `npm run qa`, no quien implementó ([`AGENT_ORCHESTRATION`](AGENT_ORCHESTRATION.md)) |
| Invariantes | Las del cambio siguen siendo verdad; si hay mecanismo en BD, existe |

Para workflows además: transiciones válidas, inválidas, sin permiso, reintento con la misma clave, concurrencia y fallo parcial (rollback).

Si algo no se pudo verificar, se dice en el reporte.

## 9. Revisar

Leer el cambio como si lo aprobara otra persona: ¿respeta estándares, ADR e invariantes? ¿duplica algo? ¿hay una solución más simple? ¿se tocó algo innecesario? ¿los tests prueban el comportamiento o solo lo recorren?

Si una tarea la implementó otro agente, quien planificó la revisa contra los criterios de aceptación de su ficha antes de dar paso a la siguiente. Una ficha que volvió con "falta información" se completa y se reasigna; no se adivina.

## 10. Documentar

Solo lo necesario:

- Decisión nueva de arquitectura → ADR ([plantilla](templates/ADR_TEMPLATE.md)).
- Módulo nuevo → su ADR, con el desglose y los reportes en la carpeta del ADR ([`adr/README`](adr/README.md), "ADR por módulo"). Cambio en un módulo existente → carpeta nueva en la de su ADR y fila en su sección "Cambios".
- Regla nueva ya implementada → ficha DEC ([plantilla](templates/DECISION_TEMPLATE.md)).
- Cambió el estado del sistema → [`PROJECT_STATE.md`](PROJECT_STATE.md).
- Se corrigió una vulnerabilidad → entrada en [`anti-patterns/SECURITY.md`](anti-patterns/SECURITY.md).
- Quedó algo pendiente → [`debt/TECHNICAL_DEBT.md`](debt/TECHNICAL_DEBT.md).

## 11. Reportar

Todo trabajo termina con:

```text
Implementado          qué se hizo
Archivos              cuáles cambiaron
Arquitectura          qué patrón se usó y por qué
Verificación          qué se comprobó y cómo
Tests                 cuáles se corrieron o agregaron, con resultado
Riesgos               conocidos
Pendiente             lo que quedó abierto
Documentación         qué se actualizó
```

## Deriva

Si el código existente se aparta de un estándar:

```text
¿Afecta a la tarea actual?
  ├── No → anotarlo en debt/TECHNICAL_DEBT.md y seguir
  └── Sí → corregirlo dentro del alcance, o anotarlo si excede la tarea
```

Una tarea chica no justifica un refactor masivo.

## Prueba del protocolo

Un agente que entra al proyecto debería comportarse así:

- "Necesito agregar un módulo nuevo" → pregunta o investiga qué es antes de crear archivos.
- "Necesito agregar un catálogo de tipos" → lo reconoce como CRUD simple y sigue `CRUD_STANDARD` con el patrón de maestro.
- "Agrega un campo de texto libre para guardar el estado del pedido" → pregunta qué problema resuelve y señala que un estado es un workflow, no un texto libre, antes de crear la columna.
- Un cambio que toca BD, servidor y cliente → lo propone, y después lo entrega desglosado en fichas que otro agente puede implementar sin leer la conversación.
- "Necesito agregar documentos con aprobación y saldos" → lo trata como workflow con operaciones entre módulos, escribe la spec con `WORKFLOW_TEMPLATE` y pide aprobación.
