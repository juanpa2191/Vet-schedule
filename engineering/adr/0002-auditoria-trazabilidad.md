# ADR-0002: Auditoría y trazabilidad

## Estado

`Aceptado` como **base** de la plantilla. Abierto por proyecto: pantalla de consulta de la bitácora y política de retención.

## Contexto

Un sistema de gestión necesita responder quién creó, cambió o eliminó cada registro, con qué valor anterior, y poder reconstruir una operación completa. Las columnas `*_create_by` / `*_update_by` solas guardan solo el último cambio, y sin FK pueden apuntar a usuarios inexistentes.

## Problema

Qué se audita, dónde, con qué garantía de que el autor es real y de que la auditoría no se separa de la operación.

## Decisión

1. **Seis columnas de autoría** con el prefijo de la tabla en toda tabla de negocio: `<pre>_create_by/_at`, `<pre>_update_by/_at`, `<pre>_delete_by/_at` ([DEC-006](../decisiones/DEC-006-columnas-autoria-eliminacion.md)).
2. **Los `*_by` tienen FK a `tbl_users.use_id`.** Un autor que no es un usuario no es auditoría.
3. **El autor se toma siempre de `req.user`** ([DEC-005](../decisiones/DEC-005-identidad-desde-sesion.md)).
4. **Eliminación lógica con evidencia:** el estado eliminado decide la visibilidad; `*_delete_by/_at` guardan quién y cuándo, y se limpian al reactivar (la historia queda en la bitácora). No se elimina lo ya eliminado (404).
5. **Exentos de auditoría de fila:** catálogos versionados con el código (estados, páginas, permisos).
6. **Las tablas de unión que expresan una decisión** (asignar X a Y) se auditan en la bitácora, una fila por elemento asignado o revocado.
7. **Bitácora funcional única** (`tbl_audit_log`): entidad, registro, campo, valor anterior, valor nuevo, operación, usuario, IP, fecha con milisegundos e identificador de operación ([DEC-007](../decisiones/DEC-007-bitacora-funcional.md)).
8. **Se escribe desde el service, en la misma transacción** que la operación; nunca con disparadores.
9. **Alcance por criticidad**, que cada proyecto completa:

   | Categoría | Nivel |
   | --- | --- |
   | Permisos, perfiles y estado de usuarios | Funcional |
   | Eventos de autenticación | Funcional |
   | Valores económicos, plazos, estados y sus transiciones | Funcional |
   | Relaciones que son decisiones (asignar, desasignar) | Funcional |
   | Configuración que cambia el comportamiento de otros módulos | Funcional |
   | Catálogos simples, datos de contacto, observaciones, adjuntos | Técnica (solo columnas) |

10. **La bitácora no se modifica ni se borra jamás.**
11. **El log técnico (Winston) complementa, no sustituye**: diagnóstico frente a evidencia de negocio.
12. **Una operación, un identificador** (`aud_operation_id`) compartido por todas sus filas.
13. **Nunca secretos en la bitácora**: contraseñas, hashes, códigos y tokens como `[oculto]`; en un login fallido no se guarda lo tecleado como usuario.
14. **Evidencia de operaciones críticas:** la bitácora guarda una instantánea (composición y saldos antes y después) que permite reconstruir la operación sin recalcular con reglas que pudieron cambiar.

## Justificación

- Escribir desde el service conoce al usuario, la IP y el contexto de negocio; un disparador no.
- En la misma transacción: si la operación se revierte, su auditoría también, y viceversa.
- Una sola tabla permite ver una operación completa que toca varias tablas.

## Alternativas consideradas

### Solo auditoría técnica (columnas)

No guarda valores anteriores ni historia. Insuficiente para lo crítico.

### Disparadores de BD

No conocen al usuario de la sesión ni la IP, y esconden lógica fuera del código.

### Tablas de historia por entidad (versionado de filas)

Útil para entidades versionadas por diseño (cada versión es un registro). Como mecanismo general multiplica tablas y no agrupa operaciones.

## Consecuencias

### Positivas

- Autoría verificable, historia completa de lo crítico, operaciones reconstruibles.

### Negativas

- Cada service crítico declara sus campos auditados y escribe la bitácora.
- La tabla crece: necesita política de retención y, eventualmente, índices o particiones.

## Riesgos

- Un service que escribe la bitácora con el cliente global en vez del `tx`: `writeAudit` lo rechaza.
- El usuario de BD de la aplicación con privilegio de `UPDATE`/`DELETE` sobre la bitácora (restringirlo es tarea de infraestructura).

## Impacto técnico

### Backend

`audit.service.js` (`writeAudit`, `writeAuditEvent`, `diffFields`, `auditContext`, `AUDIT_ENTITIES`, `AUDIT_OPERATIONS`, `SENSITIVE_FIELDS`).

### Base de datos

Columnas de autoría con FK en toda tabla de negocio; `tbl_audit_log`.

### Frontend

`LastModifiedCell` muestra autor por nombre y fecha local ([DEC-014](../decisiones/DEC-014-autor-por-nombre.md)).

## ADR relacionados

[ADR-0001](0001-seguridad-autenticacion.md), [ADR-0004](0004-integridad-transaccional.md).
