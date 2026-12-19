# Patrón: operación entre módulos

**Cuándo:** nivel 4. Una operación cambia varios agregados, o valida saldos que se derivan de otros registros. Ejemplos típicos: crear un agregado con sus hijos y sus efectos en una sola petición; registrar un documento que cambia el estado de su padre; aprobar un documento que consume un saldo y puede cerrar al padre.

El diseño de cada una se registra en un **catálogo de operaciones críticas** (en el ADR del dominio o en uno de integridad): escrituras, bloqueos, validaciones, idempotencia y efectos posteriores.

## Reglas

1. **Una operación, una transacción.** Todo lo que cambia va en el mismo `withLockedTransaction`, con todas las entidades declaradas de una vez.
2. **Un solo service dueño de la operación.** Llama a funciones de los otros módulos que reciben el `tx`; nunca abre transacciones propias dentro de otra.
3. **Los saldos se validan, no se escriben.** Se recalculan desde los movimientos aprobados bajo bloqueo y se comparan contra las invariantes. No hay columna de saldo que actualizar.
4. **Revalidar al aprobar**, no solo al registrar: entre ambos momentos otro usuario pudo consumir el saldo.
5. **Idempotente por clave**, guardada en la entidad creada o en el historial.
6. **Auditoría con instantánea** de la composición y los saldos al momento de la operación (antes y después), para poder reconstruir la evidencia sin recalcular con reglas que pudieron cambiar.
7. **Efectos externos después del commit**, y tolerantes al fallo: si la notificación falla, la operación ya está confirmada.
8. **Permisos de todo lo que la operación hace:** si crear el agregado registra también sus hijos, se exige el permiso de registrar esos hijos (403 sin él).

## Secuencia de referencia

Aprobar un documento que consume un saldo del padre:

```text
BEGIN
  bloquear padre → documento                      (orden de LOCK_ORDER)
  ¿clave ya registrada? → devolver el resultado previo
  verificar documento REGISTRADO · padre en un estado que lo admite
  recalcular saldos del padre desde los movimientos aprobados
  validar invariantes de saldo
  componer importes con su versión de fórmula
  documento → APROBADO · historial · auditoría con instantánea
  evaluar transiciones automáticas del padre → si aplican: padre → nuevo estado + su historial
COMMIT
después: notificaciones · archivos pendientes
```

## Antes de implementar una

Spec con [`WORKFLOW_TEMPLATE`](../templates/WORKFLOW_TEMPLATE.md), aprobación explícita, y las decisiones de negocio que la bloquean resueltas (ver [`PROJECT_STATE`](../PROJECT_STATE.md)).
