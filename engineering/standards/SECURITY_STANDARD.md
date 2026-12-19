# Estándar de seguridad

Índice de dónde vive cada regla de seguridad. Las reglas no se copian aquí para que no se desactualicen.

| Tema | Dónde está la regla |
| --- | --- |
| Pipeline de toda ruta: `verifyToken → requirePermission → schema → validate → controller` | [`ENDPOINT_STANDARD`](ENDPOINT_STANDARD.md), pasos 1–4 |
| Lo que está prohibido (SQL con nombres de columna del cliente, secretos en el body, logs con `req.body`, endpoints que revelan existencia, sockets sin JWT…) | [`ENDPOINT_STANDARD`](ENDPOINT_STANDARD.md), "Prohibido, sin excepción" |
| Qué nunca puede dejar de ser verdad | [`../invariants/SECURITY_INVARIANTS.md`](../invariants/SECURITY_INVARIANTS.md) |
| Por qué existe cada regla: incidentes reales corregidos | [`../anti-patterns/SECURITY.md`](../anti-patterns/SECURITY.md) |
| Sesiones, login, recuperación de contraseña | [ADR-0001](../adr/0001-seguridad-autenticacion.md), DEC-002 a DEC-004 |
| Modelo de permisos | [ADR-0003](../adr/0003-autorizacion-permisos.md), [DEC-026](../decisiones/DEC-026-permisos-usuario-conceder-negar.md) |
| Identidad y autor desde la sesión | [DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md) |
| Eventos de seguridad que se auditan | [DEC-008](../decisiones/DEC-008-eventos-seguridad.md) |
| Endurecimiento base (helmet, rate limit, CORS, sockets, procesos) | [DEC-011](../decisiones/DEC-011-endurecimiento-base.md) |
| Hallazgos abiertos | [`../debt/TECHNICAL_DEBT.md`](../debt/TECHNICAL_DEBT.md), "Seguridad" |

## Reglas que aplican a todo cambio

1. El backend es la autoridad. El cliente oculta; el servidor decide.
2. El sujeto y el autor salen de `req.user`. Nunca del body, la query ni un encabezado.
3. Toda ruta de negocio lleva `requirePermission`, también las de lectura. Una ruta sin permiso explícito se trata como defecto hasta que se declare pública a propósito (y la razón queda en un comentario de la ruta).
4. Sin casos especiales por usuario: el administrador es un perfil con todos los permisos, no un `if`.
5. Si el sistema restringe un alcance (por tenant, sede, proyecto), el alcance se resuelve en el servidor desde la sesión y un encabezado verificado; fuera del alcance responde **404** (no 403, para no revelar que existe), y un filtro del cliente se **suma** al alcance, nunca lo reemplaza. Un test guardián comprueba que ningún controller del área lo olvide.
6. Secretos solo en variables de entorno; el servidor no arranca sin ellos. Nunca un valor por defecto embebido.
7. El cliente no carga scripts de terceros que el proyecto no haya pedido. Al adoptar o actualizar una plantilla, revisar `index.html` en busca de píxeles y analítica.
8. Todo cambio de seguridad requiere aprobación explícita ([`AGENT_WORKFLOW`](../AGENT_WORKFLOW.md), paso 6) y, una vez corregido, una entrada en [`../anti-patterns/SECURITY.md`](../anti-patterns/SECURITY.md).
