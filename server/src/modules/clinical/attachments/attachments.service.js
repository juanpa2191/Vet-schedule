// Adjuntos de la historia clínica y foto de la mascota (ADR-0020). Alcance de clínica en todo (cli_id de la
// sesión); un id de otra clínica responde 404 o 400 sin revelar nada.
//
// Orden de escritura (decisión 6): validar → escribir el archivo (temporal y renombre) → transacción con
// la fila, la línea del historial del registro y la bitácora → si la transacción falla, borrar el archivo.
// La tarea attachments-cleanup borra lo que quede sin fila. Un adjunto no se edita ni se borra: se anula.
import crypto from "node:crypto";
import { prisma } from "../../../common/configs/prismaClient.js";
import { logger } from "../../../common/configs/logger.config.js";
import { DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { buildStorageKey, deleteFile, readStoredFile, saveFile } from "../../../common/services/fileStorage.service.js";
import { idFilter, paginate } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { dateOnlyToDate, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { RECORD_STATES } from "../clinicalRecords/clinicalRecordsTerms.js";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_STATES,
  ATTACHMENTS_PER_RECORD,
  attachmentHistoryRow,
  attachmentLabel,
  cleanOriginalName,
  detectAttachmentMime,
  isImageMime,
  isValidVoidReason,
  MESSAGES,
  PET_PHOTO_CATEGORY,
  VOID_REASON_MAX,
  VOID_REASON_MIN,
} from "./attachmentsTerms.js";

const NOT_FOUND = "No se encontró el adjunto.";
const PET_NOT_FOUND = "No se encontró la mascota.";

const ATTACHMENT_SELECT = Object.freeze({
  att_id: true,
  pet_id: true,
  clr_id: true,
  att_category: true,
  att_title: true,
  att_taken_on: true,
  att_original_name: true,
  att_mime: true,
  att_size: true,
  att_state: true,
  att_void_reason: true,
  att_voided_at: true,
  att_create_at: true,
  created_by_user: USER_NAME_SELECT,
  voided_by_user: USER_NAME_SELECT,
  tbl_clinical_records: { select: { clr_type: true, clr_attended_at: true } },
});

const toDto = (row) => ({
  attId: row.att_id,
  petId: row.pet_id,
  clrId: row.clr_id,
  recordType: row.tbl_clinical_records?.clr_type ?? null,
  recordAttendedAt: row.tbl_clinical_records?.clr_attended_at ?? null,
  category: row.att_category,
  title: row.att_title,
  takenOn: toDateOnly(row.att_taken_on),
  originalName: row.att_original_name,
  mime: row.att_mime,
  size: row.att_size,
  state: row.att_state,
  voidReason: row.att_void_reason,
  voidedAt: row.att_voided_at,
  voidedByName: userFullName(row.voided_by_user),
  createdAt: row.att_create_at,
  createdByName: userFullName(row.created_by_user),
});

// ---------------------------------------------------------------------------------------------
// Validaciones del archivo y del destino.
// ---------------------------------------------------------------------------------------------

/** Tipo (por el contenido), tamaño y huella del archivo que dejó multer. `imagesOnly` para la foto. */
export const inspectFile = (file, { imagesOnly = false } = {}) => {
  if (!file?.buffer?.length) throw httpError(400, MESSAGES.empty);
  if (file.buffer.length > ATTACHMENT_MAX_BYTES) throw httpError(413, MESSAGES.size);
  const mime = detectAttachmentMime(file.buffer);
  if (imagesOnly && !isImageMime(mime)) throw httpError(400, MESSAGES.imageType);
  if (!mime) throw httpError(400, MESSAGES.type);
  return {
    buffer: file.buffer,
    mime,
    size: file.buffer.length,
    sha256: crypto.createHash("sha256").update(file.buffer).digest("hex"),
    originalName: cleanOriginalName(file.originalname),
  };
};

/** Mascota de la clínica, no eliminada; si no, 400 (llega del formulario) o 404 (`asNotFound`). */
const loadPet = async (client, petId, ctx, { asNotFound = false } = {}) => {
  const pet = await client.tbl_pets.findUnique({ where: { pet_id: petId }, select: { cli_id: true, sta_id: true, att_id_photo: true } });
  if (!pet || pet.cli_id !== ctx.cliId || pet.sta_id === DELETED_STATUS) throw asNotFound ? notFound(PET_NOT_FOUND) : httpError(400, "La mascota no existe.");
  return pet;
};

/**
 * Registro de la misma mascota y clínica, no anulado, con lugar para un adjunto más (DOM-30, DOM-31).
 * Bajo el bloqueo del registro, el conteo de los 20 activos es exacto.
 */
const loadTargetRecord = async (client, { clrId, petId }, ctx) => {
  const record = await client.tbl_clinical_records.findUnique({ where: { clr_id: clrId }, select: { clr_id: true, cli_id: true, pet_id: true, clr_state: true } });
  if (!record || record.cli_id !== ctx.cliId) throw httpError(400, "El registro clínico no existe.");
  if (record.pet_id !== petId) throw httpError(400, MESSAGES.recordOtherPet);
  if (record.clr_state === RECORD_STATES.VOIDED) throw httpError(409, MESSAGES.recordVoided);
  const active = await client.tbl_attachments.count({ where: { cli_id: ctx.cliId, clr_id: clrId, att_state: ATTACHMENT_STATES.ACTIVE } });
  if (active >= ATTACHMENTS_PER_RECORD) throw httpError(409, MESSAGES.recordFull);
  return record;
};

const assertTakenOn = async (takenOn, ctx) => {
  if (!takenOn) return;
  if (takenOn > (await clinicToday(ctx.cliId))) throw httpError(400, "La fecha del examen o de la foto no puede ser futura.");
};

// ---------------------------------------------------------------------------------------------
// Escritura: archivo primero, fila después (decisión 6).
// ---------------------------------------------------------------------------------------------

const IDEMPOTENCY_TARGET = Object.freeze({
  model: "tbl_attachments",
  keyField: "att_idempotency_key",
  hashField: "att_idempotency_hash",
  ownerField: "att_create_by",
  replay: (row) => ({ message: row.att_category === PET_PHOTO_CATEGORY ? "Foto guardada." : "Adjunto guardado.", attId: row.att_id }),
});

/**
 * Escribe el archivo y corre `work(tx, { attId, storageKey })` en la transacción bloqueada; si la
 * transacción falla (o pierde la carrera de idempotencia), borra el archivo.
 */
const withStoredFile = async ({ inspected, locks, ctx }, work) => {
  const attId = newId();
  const storageKey = buildStorageKey({ cliId: ctx.cliId, attId });
  await saveFile({ key: storageKey, buffer: inspected.buffer });
  try {
    return await withLockedTransaction(locks, (tx) => work(tx, { attId, storageKey }));
  } catch (err) {
    await deleteFile(storageKey).catch((deleteErr) => logger.error(`[attachments] no se pudo borrar ${attId} tras un fallo: ${deleteErr.message}`));
    throw err;
  }
};

const insertAttachment = (tx, { attId, storageKey, petId, clrId, category, title, takenOn, inspected, idempotencyData }, ctx) =>
  tx.tbl_attachments.create({
    data: {
      att_id: attId,
      cli_id: ctx.cliId,
      pet_id: petId,
      clr_id: clrId ?? null,
      att_category: category,
      att_title: title || null,
      att_taken_on: takenOn ? dateOnlyToDate(takenOn) : null,
      att_original_name: inspected.originalName,
      att_mime: inspected.mime,
      att_size: inspected.size,
      att_sha256: inspected.sha256,
      att_storage_key: storageKey,
      att_state: ATTACHMENT_STATES.ACTIVE,
      ...idempotencyData,
      att_create_by: ctx.useId,
      att_update_by: ctx.useId,
    },
  });

const auditAttachmentCreate = (tx, row, ctx) =>
  writeAudit(tx, {
    entity: AUDIT_ENTITIES.ATTACHMENT,
    recordId: row.att_id,
    operation: AUDIT_OPERATIONS.CREATE,
    ctx,
    changes: [
      { field: "pet_id", oldValue: null, newValue: row.pet_id },
      { field: "clr_id", oldValue: null, newValue: row.clr_id },
      { field: "att_category", oldValue: null, newValue: row.att_category },
      { field: "att_original_name", oldValue: null, newValue: row.att_original_name },
      { field: "att_mime", oldValue: null, newValue: row.att_mime },
      { field: "att_size", oldValue: null, newValue: row.att_size },
      { field: "att_sha256", oldValue: null, newValue: row.att_sha256 },
    ],
  });

/** Línea ATTACH o DETACH en el historial del registro y su bitácora (con el mismo id de operación). */
const recordHistory = async (tx, { action, clrId, label, reason = null }, ctx) => {
  const record = await tx.tbl_clinical_records.findUnique({ where: { clr_id: clrId }, select: { clr_state: true } });
  await tx.tbl_clinical_record_history.create({ data: { crh_id: newId(), clr_id: clrId, ...attachmentHistoryRow(action, record, ctx, reason) } });
  await writeAudit(tx, {
    entity: AUDIT_ENTITIES.CLINICAL_RECORD,
    recordId: clrId,
    operation: action === "ATTACH" ? AUDIT_OPERATIONS.ATTACH : AUDIT_OPERATIONS.DETACH,
    ctx,
    changes: action === "ATTACH" ? [{ field: "adjunto", oldValue: null, newValue: label }] : [{ field: "adjunto", oldValue: label, newValue: null }, { field: "motivo", oldValue: null, newValue: String(reason).trim() }],
  });
};

/**
 * Sube un adjunto a la mascota y, si viene, a un registro suyo. Bloquea el REGISTRO_CLINICO (para contar
 * los 20 y ver que no esté anulado) o la MASCOTA. La misma clave de idempotencia devuelve el mismo adjunto.
 */
export const uploadAttachment = async ({ petId, clrId, category, title, takenOn, file, ctx, idempotencyKey }) => {
  const inspected = inspectFile(file);
  return runIdempotent({
    target: IDEMPOTENCY_TARGET,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, clrId: clrId ?? null, category, title: title || null, takenOn: takenOn || null, sha256: inspected.sha256, size: inspected.size },
    execute: async (idempotencyData) => {
      // Antes de escribir el archivo: un id ajeno o un registro anulado no deja nada en el disco.
      await loadPet(prisma, petId, ctx);
      if (clrId) await loadTargetRecord(prisma, { clrId, petId }, ctx);
      await assertTakenOn(takenOn, ctx);
      return withStoredFile({ inspected, locks: clrId ? { REGISTRO_CLINICO: clrId } : { MASCOTA: petId }, ctx }, async (tx, { attId, storageKey }) => {
        await loadPet(tx, petId, ctx);
        if (clrId) await loadTargetRecord(tx, { clrId, petId }, ctx);
        const row = await insertAttachment(tx, { attId, storageKey, petId, clrId, category, title, takenOn, inspected, idempotencyData }, ctx);
        await auditAttachmentCreate(tx, row, ctx);
        if (clrId) await recordHistory(tx, { action: "ATTACH", clrId, label: attachmentLabel(row) }, ctx);
        return { message: "Adjunto guardado.", attId };
      });
    },
  });
};

/** Anula una fila activa ya leída: actualización condicionada a ACTIVE (otra vez → 409). */
const voidRow = async (tx, row, reason, ctx) => {
  const now = new Date();
  const { count } = await tx.tbl_attachments.updateMany({
    where: { att_id: row.att_id, cli_id: ctx.cliId, att_state: ATTACHMENT_STATES.ACTIVE },
    data: { att_state: ATTACHMENT_STATES.VOIDED, att_void_reason: reason, att_voided_at: now, att_voided_by: ctx.useId, att_update_by: ctx.useId },
  });
  if (count === 0) throw httpError(409, MESSAGES.alreadyVoided);
  await writeAudit(tx, {
    entity: AUDIT_ENTITIES.ATTACHMENT,
    recordId: row.att_id,
    operation: AUDIT_OPERATIONS.VOID,
    ctx,
    changes: [
      { field: "att_state", oldValue: ATTACHMENT_STATES.ACTIVE, newValue: ATTACHMENT_STATES.VOIDED },
      { field: "motivo", oldValue: null, newValue: reason },
    ],
  });
};

/**
 * Foto de la mascota (decisión 9): un adjunto PET_PHOTO (solo imagen) que pasa a ser la vigente; la
 * anterior se anula en la misma transacción, bajo el bloqueo de la MASCOTA (una sola vigente, DOM-33).
 */
export const savePetPhoto = async ({ petId, file, ctx, idempotencyKey }) => {
  const inspected = inspectFile(file, { imagesOnly: true });
  return runIdempotent({
    target: IDEMPOTENCY_TARGET,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, category: PET_PHOTO_CATEGORY, sha256: inspected.sha256, size: inspected.size },
    execute: async (idempotencyData) => {
      await loadPet(prisma, petId, ctx, { asNotFound: true });
      return withStoredFile({ inspected, locks: { MASCOTA: petId }, ctx }, async (tx, { attId, storageKey }) => {
        const pet = await loadPet(tx, petId, ctx, { asNotFound: true });
        const row = await insertAttachment(tx, { attId, storageKey, petId, clrId: null, category: PET_PHOTO_CATEGORY, inspected, idempotencyData }, ctx);
        await auditAttachmentCreate(tx, row, ctx);
        if (pet.att_id_photo) {
          const previous = await tx.tbl_attachments.findUnique({ where: { att_id: pet.att_id_photo }, select: { att_id: true, att_state: true } });
          if (previous?.att_state === ATTACHMENT_STATES.ACTIVE) await voidRow(tx, previous, MESSAGES.photoReplaced, ctx);
        }
        await tx.tbl_pets.update({ where: { pet_id: petId }, data: { att_id_photo: attId, pet_update_by: ctx.useId } });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.PET,
          recordId: petId,
          operation: AUDIT_OPERATIONS.UPDATE,
          ctx,
          changes: [{ field: "att_id_photo", oldValue: pet.att_id_photo, newValue: attId }],
        });
        return { message: "Foto guardada.", attId };
      });
    },
  });
};

/**
 * Anula un adjunto con motivo (decisión 8). Sin bloqueo: la actualización condicionada a ACTIVE decide.
 * Si era de un registro, deja la línea DETACH; si era la foto vigente, la mascota queda sin foto.
 */
export const voidAttachment = ({ attId, reason, ctx }) => {
  const text = String(reason ?? "").trim();
  if (!isValidVoidReason(text)) throw httpError(400, `El motivo debe tener entre ${VOID_REASON_MIN} y ${VOID_REASON_MAX} caracteres.`);
  return withTransaction(async (tx) => {
    const row = await tx.tbl_attachments.findFirst({
      where: { att_id: attId, cli_id: ctx.cliId },
      select: { att_id: true, pet_id: true, clr_id: true, att_state: true, att_title: true, att_original_name: true },
    });
    if (!row) throw notFound(NOT_FOUND);
    await voidRow(tx, row, text, ctx);
    if (row.clr_id) await recordHistory(tx, { action: "DETACH", clrId: row.clr_id, label: attachmentLabel(row), reason: text }, ctx);
    const { count } = await tx.tbl_pets.updateMany({ where: { pet_id: row.pet_id, cli_id: ctx.cliId, att_id_photo: attId }, data: { att_id_photo: null, pet_update_by: ctx.useId } });
    if (count > 0) {
      await writeAudit(tx, { entity: AUDIT_ENTITIES.PET, recordId: row.pet_id, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes: [{ field: "att_id_photo", oldValue: attId, newValue: null }] });
    }
    return { message: "Adjunto anulado." };
  });
};

// ---------------------------------------------------------------------------------------------
// Lectura.
// ---------------------------------------------------------------------------------------------

/**
 * Adjuntos de una mascota (o de un registro suyo), los más recientes primero. Solo activos, salvo
 * `includeVoided` para quien puede anular (`canSeeVoided`). Las fotos de perfil no salen en la galería
 * salvo que se pidan con su categoría.
 */
export const listAttachments = async ({ petId, clrId, category, includeVoided, page, limit }, ctx, { canSeeVoided = false } = {}) => {
  await loadPet(prisma, petId, ctx, { asNotFound: true });
  const where = {
    AND: [
      { cli_id: ctx.cliId, pet_id: petId },
      idFilter("clr_id", clrId),
      category ? { att_category: category } : { att_category: { not: PET_PHOTO_CATEGORY } },
      includeVoided && canSeeVoided ? null : { att_state: ATTACHMENT_STATES.ACTIVE },
    ].filter(Boolean),
  };
  const result = await paginate(prisma.tbl_attachments, { where, select: ATTACHMENT_SELECT, orderBy: [{ att_create_at: "desc" }, { att_id: "desc" }] }, { page, limit });
  return { ...result, results: result.results.map(toDto) };
};

const FILE_SELECT = Object.freeze({ att_id: true, att_state: true, att_mime: true, att_size: true, att_original_name: true, att_storage_key: true });

/** Fila de un adjunto para entregar su archivo; uno anulado solo para quien puede verlos. Otra clínica: 404. */
export const getAttachmentFileRow = async (attId, ctx, { canSeeVoided = false } = {}) => {
  const row = await prisma.tbl_attachments.findFirst({ where: { att_id: attId, cli_id: ctx.cliId }, select: FILE_SELECT });
  if (!row || (row.att_state !== ATTACHMENT_STATES.ACTIVE && !canSeeVoided)) throw notFound(NOT_FOUND);
  return row;
};

/** Fila de la foto vigente de la mascota; sin foto, 404. */
export const getPetPhotoRow = async (petId, ctx) => {
  const pet = await loadPet(prisma, petId, ctx, { asNotFound: true });
  if (!pet.att_id_photo) throw notFound("La mascota no tiene foto.");
  const row = await prisma.tbl_attachments.findFirst({ where: { att_id: pet.att_id_photo, cli_id: ctx.cliId, att_state: ATTACHMENT_STATES.ACTIVE }, select: FILE_SELECT });
  if (!row) throw notFound("La mascota no tiene foto.");
  return row;
};

/**
 * La foto vigente en memoria para incrustarla en un PDF (carnet): solo JPEG o PNG, que es lo que pdfkit
 * dibuja. Sin foto, WebP o sin archivo en el disco → null (el PDF sale sin foto).
 */
export const readPetPhotoForPdf = async (attIdPhoto, ctx) => {
  if (!attIdPhoto) return null;
  const row = await prisma.tbl_attachments.findFirst({
    where: { att_id: attIdPhoto, cli_id: ctx.cliId, att_state: ATTACHMENT_STATES.ACTIVE },
    select: { att_id: true, att_mime: true, att_storage_key: true },
  });
  if (!row || !["image/jpeg", "image/png"].includes(row.att_mime)) return null;
  const buffer = await readStoredFile(row.att_storage_key);
  if (!buffer) logger.error(`[attachments] archivo no disponible en el disco: ${row.att_id}`);
  return buffer;
};

/** Bytes ocupados por los adjuntos de cada clínica (activos y anulados), para la plataforma (decisión 11). */
export const storageBytesByClinic = async (cliIds) => {
  if (!cliIds.length) return new Map();
  const rows = await prisma.tbl_attachments.groupBy({ by: ["cli_id"], where: { cli_id: { in: cliIds } }, _sum: { att_size: true } });
  return new Map(rows.map((row) => [row.cli_id, Number(row._sum.att_size ?? 0)]));
};
