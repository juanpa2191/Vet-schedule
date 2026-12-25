// Reglas puras de la historia clínica, sin BD (ADR-0009; STATE_MACHINE): estados, transiciones, qué
// admite cada estado y las guardas que comparten consulta, vacunación y fórmula. Nada fuera de esta
// tabla cambia el estado de un registro clínico.

export const RECORD_TYPES = Object.freeze({ CONSULTATION: "CONSULTATION", VACCINATION: "VACCINATION", PRESCRIPTION: "PRESCRIPTION", DEWORMING: "DEWORMING" });

export const RECORD_STATES = Object.freeze({ OPEN: "OPEN", CLOSED: "CLOSED", VOIDED: "VOIDED" });

/** Acción del historial (tbl_clinical_record_history.crh_action) por transición. */
export const TRANSITIONS = Object.freeze({
  create: { from: [null], to: RECORD_STATES.OPEN, action: "CREATE", requiresReason: false },
  close: { from: [RECORD_STATES.OPEN], to: RECORD_STATES.CLOSED, action: "CLOSE", requiresReason: false },
  correct: { from: [RECORD_STATES.CLOSED], to: RECORD_STATES.CLOSED, action: "CORRECT", requiresReason: true },
  void: { from: [RECORD_STATES.OPEN, RECORD_STATES.CLOSED], to: RECORD_STATES.VOIDED, action: "VOID", requiresReason: true },
});

/** Qué escrituras admite cada estado. `edit` es editar libremente, solo en elaboración. */
export const STATE_ALLOWS = Object.freeze({
  [RECORD_STATES.OPEN]: ["edit", "close", "void"],
  [RECORD_STATES.CLOSED]: ["correct", "void"],
  [RECORD_STATES.VOIDED]: [],
});

export const REASON_MIN = 10;
export const REASON_MAX = 500;

const STATE_NAMES = Object.freeze({ OPEN: "en elaboración", CLOSED: "cerrado", VOIDED: "anulado" });
const ACTION_NAMES = Object.freeze({ create: "crear", close: "cerrar", correct: "corregir", void: "anular", edit: "editar" });

const conflict = (message) => Object.assign(new Error(message), { statusCode: 409 });

/** La transición existe desde el estado actual; devuelve su regla (y de ahí el estado destino). */
export const assertTransition = (name, current) => {
  const rule = TRANSITIONS[name];
  if (!rule || !rule.from.includes(current ?? null)) {
    throw conflict(`No se puede ${ACTION_NAMES[name] ?? name} un registro ${STATE_NAMES[current] ?? current}.`);
  }
  return rule;
};

/** El estado admite la escritura (por ejemplo, `edit` solo en elaboración). */
export const assertStateAllows = (action, current) => {
  if (!STATE_ALLOWS[current]?.includes(action)) {
    throw conflict(`No se puede ${ACTION_NAMES[action] ?? action} un registro ${STATE_NAMES[current] ?? current}.`);
  }
};

/** Motivo de corrección o anulación: entre 10 y 500 caracteres, sin contar espacios de los extremos. */
export const isValidReason = (reason) => {
  const length = String(reason ?? "").trim().length;
  return length >= REASON_MIN && length <= REASON_MAX;
};

/**
 * DOM-09: quien cierra es el veterinario responsable y tiene tarjeta profesional. `signer` es el
 * usuario que actúa ({ useId, professionalCard }). Devuelve el mensaje del impedimento, o null.
 */
export const closeBlocker = (record, signer) => {
  if (record.use_id_vet !== signer.useId) return "Solo el veterinario responsable puede cerrar el registro.";
  if (!signer.professionalCard) return "Para cerrar un registro necesitas tarjeta profesional en tu usuario.";
  return null;
};

/** Fila del historial de una transición ya verificada (misma tabla que el service: STATE_MACHINE). */
export const historyRow = (name, fromState, ctx, reason = null) => {
  const rule = assertTransition(name, fromState);
  return {
    crh_action: rule.action,
    crh_state_from: fromState ?? null,
    crh_state_to: rule.to,
    crh_reason: rule.requiresReason ? String(reason).trim() : null,
    crh_operation_id: ctx.operationId,
    crh_create_by: ctx.useId,
  };
};

/**
 * Acciones que el estado y las guardas permiten a quien consulta (STATE_MACHINE: el cliente las cruza
 * con sus permisos). Cerrar y corregir los ofrece solo al responsable; anular, a cualquiera.
 */
export const allowedActions = (record, viewer) =>
  (STATE_ALLOWS[record.clr_state] ?? []).filter((action) => {
    if (action === "close") return closeBlocker(record, viewer) === null;
    if (action === "edit" || action === "correct") return record.use_id_vet === viewer.useId;
    return true;
  });

/** Solo el veterinario responsable edita o corrige el contenido (ADR-0009). `what`: "la consulta", "la fórmula"… */
export const assertResponsibleVet = (record, ctx, verb, what) => {
  if (record.use_id_vet !== ctx.useId) throw Object.assign(new Error(`Solo el veterinario responsable puede ${verb} ${what}.`), { statusCode: 403 });
};

/**
 * Idempotencia de una transición (cerrar, corregir) en los subtipos: la clave vive en la fila del
 * historial que esa transición escribe (crh_idempotency_key).
 */
export const historyIdempotencyTarget = (replayMessage) =>
  Object.freeze({
    model: "tbl_clinical_record_history",
    keyField: "crh_idempotency_key",
    hashField: "crh_idempotency_hash",
    ownerField: "crh_create_by",
    replay: () => ({ message: replayMessage }),
  });

/** Valor comparable (texto o null) de una columna de texto, entero, id o fecha. */
const columnText = (type, value) => {
  if (value === null || value === undefined || value === "") return null;
  if (type === "date") return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  return String(value);
};

/**
 * Cambios entre dos versiones de las columnas de un subtipo, con el formato de la bitácora
 * ({ field, oldValue, newValue }). `fields` es la lista { column, type } del subtipo.
 */
export const columnChanges = (fields, before, after) =>
  fields.flatMap(({ column, type }) => {
    const oldValue = columnText(type, before?.[column]);
    const newValue = columnText(type, after?.[column]);
    return oldValue === newValue ? [] : [{ field: column, oldValue, newValue }];
  });
