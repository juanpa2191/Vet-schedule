# Patrón: máquina de estados

**Cuándo:** nivel 3. Reglas en [`WORKFLOW_STANDARD`](../standards/WORKFLOW_STANDARD.md).

Lo que fijó la primera implementación en el proyecto de origen, y que se repite en cada workflow:

- El estado va en su propia columna (`<pre>_state`, con `CHECK`), no en `sta_id`.
- Las reglas sin BD (transiciones, qué admite cada estado) viven en un módulo aparte del service (`<módulo>Terms.js`), sin Prisma, y se prueban sin mocks.
- El service pide la transición con `assertTransition(nombre, estadoActual)` **antes de escribir** y toma de ahí el estado destino; nunca escribe la constante del estado a mano. Una transición no declarada, o declarada desde otro estado, responde **409** con la transición y el estado actual.
- `historyRow` usa la misma verificación: el historial no puede registrar algo que la tabla no permite.
- "El estado actual no admite la acción" (`assertStateAllows`) responde **409** con el nombre del estado.
- El detalle devuelve `allowedActions` (de `STATE_ALLOWS`) y el cliente lo cruza con los permisos para mostrar u ocultar acciones.
- Cada transición declara su `permission` en la tabla. Dos transiciones pueden compartir endpoint (anular una registrada y anular una aprobada): la ruta exige el permiso base, y el service elige la transición con el estado leído bajo bloqueo y exige el permiso de esa regla.
- Un **estado superpuesto** (suspendido) declara su vuelta con `to: PREVIOUS_STATE`: se guarda el estado previo y `assertTransition` lo resuelve, verificando que sea uno desde el que se pudo entrar.
- **Una transición puede dispararse dentro de otro acto** (reanudar al registrar un documento): el acto exige además el permiso de la transición, verificado en el service con el estado bajo bloqueo.
- Una transición automática viaja con la clave de idempotencia del hecho que la dispara; la columna de clave del historial queda para las manuales.
- Un módulo que depende del estado de otro consulta la tabla de ese otro (`STATE_ALLOWS` del padre lista las acciones del hijo), no la copia.

## Tabla de transiciones en el código

Una sola declaración por entidad, en su `<módulo>Terms.js`. Nada fuera de ella cambia el estado.

```js
export const STATES = Object.freeze({ REGISTERED: "REGISTERED", APPROVED: "APPROVED", CANCELLED: "CANCELLED" });

export const TRANSITIONS = Object.freeze({
  approve:         { from: [STATES.REGISTERED], to: STATES.APPROVED,  permission: PERMISSIONS.<área>.<módulo>.approve },
  cancel:          { from: [STATES.REGISTERED], to: STATES.CANCELLED, permission: PERMISSIONS.<área>.<módulo>.cancel, requiresReason: true },
  cancelApproved:  { from: [STATES.APPROVED],   to: STATES.CANCELLED, permission: PERMISSIONS.<área>.<módulo>.cancelApproved, requiresReason: true },
});

// Qué escrituras admite cada estado.
export const STATE_ALLOWS = Object.freeze({
  [STATES.REGISTERED]: ["edit", "approve", "cancel", "delete"],
  [STATES.APPROVED]:   ["cancelApproved"],
  [STATES.CANCELLED]:  [],
});

export const assertTransition = (name, current) => {
  const rule = TRANSITIONS[name];
  if (!rule || !rule.from.includes(current)) {
    throw Object.assign(new Error(`No se puede ${name} desde el estado ${current}.`), { statusCode: 409 });
  }
  return rule;
};
```

`APPROVED → REGISTERED` no aparece: una transición que no está declarada no existe.

## Ejecutar una transición

```js
export const approve = ({ id, ctx, idempotencyKey }) =>
  runIdempotent({
    target: HISTORY_IDEMPOTENCY,                // la clave vive en la tabla de historial
    key: idempotencyKey, ownerId: ctx.useId, payload: { id, action: "approve" },
    execute: async (idempotencyData) => {
      const parentId = await parentIdOf(id);    // ver "El id del padre"
      return withLockedTransaction({ PADRE: parentId, ENTIDAD: id }, async (tx) => {
        const current = await tx.tbl_x.findUnique(/* estado actual, ya bajo bloqueo */);
        const rule = assertTransition("approve", current.x_state);
        // guardas de negocio bajo bloqueo: saldos, estado del padre… (ADR-0004)
        await tx.tbl_x.update({ /* x_state: rule.to, fecha de aprobación */ });
        await tx.tbl_x_status_history.create({ data: { ...historyRow(current.x_state, "approve", ctx), ...idempotencyData } });
        await writeAudit(tx, { entity: AUDIT_ENTITIES.X, recordId: id, operation: AUDIT_OPERATIONS.APPROVE, ctx, changes: [/* … */] });
        // transiciones automáticas que dispara este evento (evaluar el cierre del padre…)
        return { message: "Aprobado correctamente." };
      });
    },
  });
// después del commit: notificaciones (ASYNC_OPERATION)
```

## El id del padre

Para bloquear primero el padre hay que saber cuál es, y leerlo antes del bloqueo va contra [ADR-0004](../adr/0004-integridad-transaccional.md) (decisión 4). Se resuelve así: **el id del padre se lee antes del bloqueo solo si no puede cambiar después de crear el hijo** (una FK que ninguna operación edita). Si puede cambiar, se bloquea el hijo, se lee el padre, y se verifica bajo bloqueo que no haya cambiado (o se reintenta).

## Decisiones que cada workflow deja escritas en su spec

- Si la repetición de una transición ya aplicada se reconoce por la clave, por la precondición de estado o por ambas (recomendado: ambas).
- Nombres de acciones, estados y permisos.
- Qué estados son terminales y si hay reapertura.
