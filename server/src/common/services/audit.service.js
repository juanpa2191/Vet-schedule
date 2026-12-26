// Bitácora funcional tbl_audit_log (ADR-0002, DEC-007, DEC-008). Se escribe desde el service,
// dentro de la misma transacción que la operación. Nunca con disparadores; nunca se modifica.
import { randomUUID } from "node:crypto";
import { prisma } from "../configs/prismaClient.js";
import { newId } from "../utils/id.utils.js";

export const AUDIT_ENTITIES = Object.freeze({
  AUTH: "AUTH",
  SESSION: "SESION",
  USER: "USUARIO",
  PROFILE: "PERFIL",
  PROFILE_PERMISSION: "PERMISO_PERFIL",
  USER_PERMISSION: "PERMISO_USUARIO",
  CLINIC: "CLINICA",
  OWNER: "PROPIETARIO",
  DATA_CONSENT: "CONSENTIMIENTO",
  PET: "MASCOTA",
  CLINICAL_RECORD: "REGISTRO_CLINICO",
  APPOINTMENT: "CITA",
  PRODUCT: "PRODUCTO",
  STOCK_ENTRY: "ENTRADA_INVENTARIO",
  STOCK_MOVEMENT: "MOVIMIENTO_INVENTARIO",
  BILLING_SETTINGS: "CONFIG_FACTURACION",
  INVOICE_RESOLUTION: "RESOLUCION_FACTURACION",
  CASH_SESSION: "TURNO_CAJA",
  SALE: "VENTA",
  CREDIT_NOTE: "NOTA_CREDITO",
  CLINIC_HOURS: "HORARIO_CLINICA",
  CLINIC_CLOSURE: "CIERRE_CLINICA",
  VET_HOURS: "HORARIO_VETERINARIO",
  VET_ABSENCE: "AUSENCIA_VETERINARIO",
  REMINDER_SETTINGS: "CONFIGURACION_RECORDATORIOS",
  REMINDER: "RECORDATORIO",
  ATTACHMENT: "ADJUNTO",
  WHATSAPP_ACCOUNT: "CUENTA_WHATSAPP",
  CONVERSATION: "CONVERSACION",
});

export const AUDIT_OPERATIONS = Object.freeze({
  CREATE: "CREAR",
  UPDATE: "EDITAR",
  DELETE: "ELIMINAR",
  CHANGE_STATUS: "CAMBIAR_ESTADO",
  ASSIGN: "ASIGNAR",
  REVOKE: "REVOCAR",
  CLOSE: "CERRAR",
  CORRECT: "CORREGIR",
  VOID: "ANULAR",
  RESCHEDULE: "REPROGRAMAR",
  CONFIRM: "CONFIRMAR",
  ATTEND: "ATENDER",
  NO_SHOW: "INASISTENCIA",
  CANCEL: "CANCELAR",
  CHECK_IN: "LLEGADA",
  UNDO_CHECK_IN: "DESHACER_LLEGADA",
  URGENT: "URGENTE",
  ATTACH: "ADJUNTAR",
  DETACH: "ANULAR_ADJUNTO",
  REOPEN: "REABRIR",
  // Entrega del webhook de WhatsApp descartada: número desconocido o cuenta no activa (ADR-0023, decisión 5).
  WEBHOOK_DISCARDED: "WEBHOOK_DESCARTADO",
  LOGIN: "LOGIN",
  LOGIN_FAILED: "LOGIN_FALLIDO",
  ACCOUNT_LOCKED: "CUENTA_BLOQUEADA",
  LOGOUT: "LOGOUT",
  SESSION_REVOKED: "SESION_REVOCADA",
  // eslint-disable-next-line sonarjs/no-hardcoded-passwords -- nombre de una operación de la bitácora, no una contraseña.
  PASSWORD_CHANGED: "CONTRASENA_CAMBIADA",
});

/** Campos que nunca llegan a la bitácora con su valor. */
export const SENSITIVE_FIELDS = Object.freeze(["use_password", "password", "ses_refresh_hash", "ses_previous_hash", "token"]);
const HIDDEN = "[oculto]";

const VALID_ENTITIES = new Set(Object.values(AUDIT_ENTITIES));
const VALID_OPERATIONS = new Set(Object.values(AUDIT_OPERATIONS));

/** Contexto de auditoría desde la petición: autor siempre de req.user (DEC-005). */
export const auditContext = (req) => ({
  useId: req.user?.useId ?? null,
  // Clínica de la sesión: los services la usan como alcance de datos (ADR-0005). No va a la bitácora.
  cliId: req.user?.cliId ?? null,
  ip: req.ip ?? null,
  operationId: randomUUID(),
});

/** Contexto para acciones sin sesión (login fallido, robo de refresh). */
export const anonymousContext = (ip) => ({ useId: null, cliId: null, ip: ip ?? null, operationId: randomUUID() });

const toText = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/**
 * Cambios campo a campo entre `before` y `after`, solo en los campos declarados por el service.
 * Devuelve [{ field, oldValue, newValue }]; los sensibles quedan como "[oculto]".
 */
export const diffFields = (before, after, fields) =>
  fields
    .filter((field) => after[field] !== undefined && toText(before?.[field]) !== toText(after[field]))
    .map((field) => ({
      field,
      oldValue: SENSITIVE_FIELDS.includes(field) ? HIDDEN : toText(before?.[field]),
      newValue: SENSITIVE_FIELDS.includes(field) ? HIDDEN : toText(after[field]),
    }));

const buildRows = ({ entity, recordId, operation, ctx, changes }) => {
  if (!VALID_ENTITIES.has(entity)) throw new Error(`Entidad de auditoría no registrada: ${entity}`);
  if (!VALID_OPERATIONS.has(operation)) throw new Error(`Operación de auditoría no registrada: ${operation}`);
  if (!ctx?.operationId) throw new Error("writeAudit necesita el contexto de auditoría (auditContext).");

  const base = {
    aud_operation_id: ctx.operationId,
    aud_entity: entity,
    aud_record_id: recordId === null || recordId === undefined ? null : String(recordId),
    aud_operation: operation,
    use_id: ctx.useId ?? null,
    aud_ip: ctx.ip ?? null,
  };
  const list = changes?.length ? changes : [{ field: null, oldValue: null, newValue: null }];
  return list.map((change) => ({
    aud_id: newId(),
    ...base,
    aud_field: change.field ?? null,
    aud_old_value: SENSITIVE_FIELDS.includes(change.field) ? HIDDEN : toText(change.oldValue),
    aud_new_value: SENSITIVE_FIELDS.includes(change.field) ? HIDDEN : toText(change.newValue),
  }));
};

/** Escribe en la bitácora dentro de la transacción. Lanza si recibe el cliente global. */
export const writeAudit = async (tx, entry) => {
  if (!tx || tx === prisma || typeof tx.tbl_audit_log?.createMany !== "function") {
    throw new Error("writeAudit debe recibir el tx de la transacción, nunca el cliente global.");
  }
  await tx.tbl_audit_log.createMany({ data: buildRows(entry) });
};

/** Evento sin cambio de datos (login fallido): sin transacción. */
export const writeAuditEvent = async (entry) => {
  await prisma.tbl_audit_log.createMany({ data: buildRows(entry) });
};
