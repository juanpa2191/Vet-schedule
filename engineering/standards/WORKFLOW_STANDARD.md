# Estándar de workflows

Aplica a toda entidad de nivel 3 ([`MODULE_STANDARD`](MODULE_STANDARD.md)): la que tiene un ciclo de vida con acciones que no son "editar" (aprobar, anular, suspender, cerrar, reabrir). La forma concreta está en [`patterns/STATE_MACHINE.md`](../patterns/STATE_MACHINE.md).

## Reglas

1. **Los estados y las transiciones se declaran en el código**, en una tabla de transiciones: estado origen, acción, estado destino, permiso y guardas. Una transición no declarada se rechaza. No hay un "PUT del estado".
2. **El estado de negocio no es `sta_id`.** `sta_id` sigue siendo visibilidad y eliminación lógica. El ciclo de vida va en su propia columna (`<pre>_state`, con `CHECK` sobre los valores permitidos).
3. **Una acción por transición**, con endpoint propio (`approve_<x>`, `cancel_<x>`, `suspend_<x>`) y permiso propio. Editar datos no cambia el estado.
4. **Historial de estados obligatorio:** una tabla `tbl_<x>_status_history` con estado anterior, estado nuevo, motivo, autor, fecha y las columnas de idempotencia. Se escribe en la misma transacción que la transición.
5. **Toda transición bloquea la raíz del agregado primero** (`withLockedTransaction`) y verifica bajo bloqueo el estado actual y las guardas. Nunca se decide con un estado leído antes del bloqueo.
6. **Idempotente por precondición y por clave:** exige `Idempotency-Key`, y repetir una transición ya aplicada devuelve el mismo resultado en vez de fallar o aplicarla dos veces ([ADR-0004](../adr/0004-integridad-transaccional.md), decisión 7).
7. **Transiciones automáticas** (la entidad pasa sola a otro estado cuando se cumplen condiciones) se evalúan dentro de la transacción del evento que las dispara, bajo el mismo bloqueo, no en un proceso aparte. Dejan historial con autor de sistema y la foto de las condiciones en la bitácora.
8. **Estados terminales** no tienen salida, salvo una reapertura declarada con permiso propio y motivo.
9. **Qué se puede escribir en cada estado** se declara junto a la tabla de transiciones (`STATE_ALLOWS`). La consulta nunca se bloquea por estado. "El estado actual no admite la acción" responde **409** con el nombre del estado.
10. **Un módulo que depende del estado de otro** consulta la tabla del otro, no la copia.
11. **Motivos de transiciones manuales** (anular, suspender) salen de un catálogo con ámbito por acto, más una observación libre cuando el ADR la pide.
12. **Auditoría funcional** de toda transición (`writeAudit`), además del historial.
13. **Efectos externos después del commit:** notificaciones, sockets, archivos. Su fallo no revierte la transición.

## Spec obligatoria

Antes de implementar, [`templates/WORKFLOW_TEMPLATE.md`](../templates/WORKFLOW_TEMPLATE.md) completa: estados, transiciones permitidas y prohibidas, guardas, efectos, transacciones, permisos, auditoría, concurrencia, idempotencia y escenarios de fallo. Requiere aprobación explícita.

## Verificación

Tests de: cada transición válida, cada transición prohibida, transición sin permiso, reintento con la misma clave, dos transiciones concurrentes sobre el mismo registro y rollback ante fallo parcial. Las reglas puras (tabla de transiciones, `STATE_ALLOWS`) se prueban sin mocks.
