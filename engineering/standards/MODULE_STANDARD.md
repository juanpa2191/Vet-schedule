# Estándar de módulos: clasificación

Todo módulo nuevo se clasifica **antes** de diseñarlo. La clase decide qué estándares y patrones aplican. Sale del dominio (qué reglas tiene la entidad), no del nombre del pedido.

## Niveles

| Nivel | Qué lo define | Ejemplos típicos | Aplica |
| --- | --- | --- | --- |
| **1 · CRUD simple** | Catálogo con pocas reglas, sin ciclo de vida, sin hijos. Auditoría técnica | Tipos de documento, tipos de dirección, catálogos de clasificación, notificaciones | [`CRUD_STANDARD`](CRUD_STANDARD.md), [`SIMPLE_CRUD`](../patterns/SIMPLE_CRUD.md) |
| **2 · CRUD complejo** | CRUD con colecciones hijas, dependencias que bloquean la eliminación, reglas propias, o auditoría funcional | Usuarios, perfiles, permisos, terceros con contactos, un catálogo con configuración versionada | [`CRUD_STANDARD`](CRUD_STANDARD.md), [`COMPLEX_CRUD`](../patterns/COMPLEX_CRUD.md) |
| **3 · Workflow** | La entidad tiene estados y transiciones con reglas; hay acciones que no son "editar" (aprobar, anular, suspender) | Documentos con aprobación, solicitudes, órdenes con cierre | [`WORKFLOW_STANDARD`](WORKFLOW_STANDARD.md), [`STATE_MACHINE`](../patterns/STATE_MACHINE.md) |
| **4 · Operación entre módulos** | Una operación cambia varios agregados o valida saldos derivados | Crear un agregado con sus hijos y efectos; aprobar un documento que consume un saldo | [`TRANSACTIONAL_WORKFLOW`](../patterns/TRANSACTIONAL_WORKFLOW.md), [`CROSS_MODULE_OPERATION`](../patterns/CROSS_MODULE_OPERATION.md), [ADR-0004](../adr/0004-integridad-transaccional.md) |

## Cómo decidir

```text
¿La entidad tiene estados con transiciones que no son "activo/inactivo"?  → nivel 3 como mínimo
¿Alguna operación cambia otra entidad o un saldo?                         → esa operación es nivel 4
¿Tiene colecciones hijas, bloqueos por uso o auditoría funcional?          → nivel 2
Si no                                                                      → nivel 1
```

`activo / inactivo / eliminado` (`sta_id`) **no** es un workflow: es el estado de visibilidad de todo registro.

Un módulo puede mezclar niveles: una entidad de nivel 3 puede tener operaciones de nivel 4. Se documenta cada operación con su nivel.

## Qué exige cada nivel

| Exigencia | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- |
| Pipeline de [`ENDPOINT_STANDARD`](ENDPOINT_STANDARD.md) | ✔ | ✔ | ✔ | ✔ |
| Seis columnas de autoría + eliminación lógica | ✔ | ✔ | ✔ | ✔ |
| Idempotencia al crear | ✔ | ✔ | ✔ | ✔ |
| Bloqueo del registro al editar o eliminar (`withLockedTransaction`) | ✔ | ✔ | ✔ | ✔ |
| Bitácora funcional (`writeAudit`) | según [ADR-0002](../adr/0002-auditoria-trazabilidad.md) | según ADR-0002 | ✔ | ✔ |
| Bloqueo de eliminación por uso | si el ADR lo pide | ✔ | ✔ | ✔ |
| Tabla de historial de estados + transiciones idempotentes | — | — | ✔ | ✔ |
| Spec con estados, transiciones y guardas ([`WORKFLOW_TEMPLATE`](../templates/WORKFLOW_TEMPLATE.md)) | — | — | ✔ | ✔ |
| Catálogo de invariantes que toca y su mecanismo | — | si tiene | ✔ | ✔ |
| Aprobación explícita antes de implementar | recomendada | ✔ | ✔ | ✔ |

## Dónde vive un módulo

- Servidor: `server/src/modules/<área>/<módulo>/` con `*.routes.js`, `*.validation.js`, `*.controller.js`, `*.service.js`, y `*.uniques.js` si sus tablas tienen `UNIQUE` ([DEC-036](../decisiones/DEC-036-mensajes-duplicado-unique.md)). Montado en `modules/main.routes.js` bajo `/api/<área>/<módulo>`; sus `UNIQUE`, en `modules/main.uniques.js`. Las reglas puras (sin BD) de un módulo complejo van en un archivo aparte del service (`<módulo>Terms.js`), sin Prisma, para probarlas sin mocks.
- Cliente: `client/src/views/<área>/<módulo>/` con `<Modulo>Page.jsx` y `components/<Modulo>Dialog.jsx`; API en `client/src/api/requests/<módulo>Api.js`.
- Tests: `server/test/` espejando `server/src/`.

**Registro cerrado.** Esta sección es la lista completa de lugares donde puede vivir un módulo. Un área, una carpeta de primer nivel o un prefijo de URL que no esté aquí **no existe**, y crearlo requiere una decisión nueva (ficha DEC) aprobada antes de escribir código. En el cliente, las pantallas van **solo** en `client/src/views/` (`views/pages/` es para login y recuperación).

Áreas:

| Área | Qué contiene | Decisión |
| --- | --- | --- |
| `auth/` | Autenticación, sesión, recuperación, preferencias propias | Base |
| `security/` | Usuarios, perfiles, permisos | Base |
| `app/` | Transversales: menú, sesión, notificaciones, documentos, health | Base |
| `admin/` | Catálogos (maestros) del dominio | Base ([DEC-017](../decisiones/DEC-017-areas-idioma-nombres.md)) |
| `clinical/` | Atención veterinaria: propietarios, mascotas, historia clínica, consulta, vacunación, fórmula, agenda | [DEC-042](../decisiones/DEC-042-area-clinical.md) |
| `platform/` | Administración de la plataforma: clínicas cliente y su primer usuario. Solo para la clínica Plataforma | [DEC-046](../decisiones/DEC-046-area-platform.md) |
| `inventory/` | Inventario de la clínica: productos, lotes, entradas, salidas, ajustes, bajas e historial | [DEC-047](../decisiones/DEC-047-area-inventory.md) |
| `billing/` | Caja y facturación: turnos, ventas, pagos, notas crédito, numeraciones y documentos electrónicos | [DEC-048](../decisiones/DEC-048-area-billing.md) |

Nombres de varias palabras: carpeta, archivos y segmento de URL en camelCase (`identityDocuments`); acciones en snake_case (`save_identity_document`). Ver [DEC-017](../decisiones/DEC-017-areas-idioma-nombres.md).
