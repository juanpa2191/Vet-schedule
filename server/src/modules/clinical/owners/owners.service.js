// Propietarios (ADR-0007): CRUD complejo con alcance de clínica (cli_id de la sesión, ctx.cliId).
// Alta y primer consentimiento en una sola transacción (DOM-04); los consentimientos son solo de
// inserción y la revocación no se deshace. Con mascotas no se elimina: se desactiva.
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS, STATUS_NAMES } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { containsFilter, countByStatus, filtersWhere, MAX_ROWS, paginate, resolveOrderBy } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { dateOnlyToDate, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { currentConsent, PRIVACY_POLICY_VERSION } from "./ownersTerms.js";

const NOT_FOUND = "No se encontró el propietario.";
// Documento y nombre: bitácora funcional (ADR-0007, "Auditoría"); el resto de contacto, técnica.
const AUDITED_FIELDS = ["own_document_type", "own_document_number", "own_name", "sta_id"];

export const OWNER_SORT_FIELDS = Object.freeze({
  name: (dir) => [{ own_name: dir }, { own_id: "asc" }],
  document: (dir) => [{ own_document_number: dir }, { own_id: "asc" }],
  status: (dir) => [{ sta_id: dir }, { own_id: "asc" }],
  updatedAt: (dir) => [{ own_update_at: dir }, { own_id: "asc" }],
});

const CONSENT_SELECT = Object.freeze({
  dco_id: true,
  dco_policy_version: true,
  dco_accepted_at: true,
  dco_method: true,
  dco_channel_email: true,
  dco_channel_sms: true,
  dco_channel_whatsapp: true,
  dco_revoked_at: true,
  dco_revoked_reason: true,
  dco_create_at: true,
  created_by_user: USER_NAME_SELECT,
  revoked_by_user: USER_NAME_SELECT,
});

const LIST_SELECT = Object.freeze({
  own_id: true,
  own_document_type: true,
  own_document_number: true,
  own_name: true,
  own_mobile: true,
  own_email: true,
  sta_id: true,
  own_update_at: true,
  updated_by_user: USER_NAME_SELECT,
  tbl_data_consents: { select: CONSENT_SELECT, orderBy: [{ dco_create_at: "desc" }, { dco_id: "desc" }], take: 5 },
  _count: { select: { tbl_pets: { where: { sta_id: { not: DELETED_STATUS } } } } },
});

const DETAIL_SELECT = Object.freeze({
  ...LIST_SELECT,
  own_phone: true,
  own_address: true,
  own_city: true,
  own_person_type: true,
  mun_id: true,
  tbl_municipalities: { select: { mun_code: true, mun_name: true, mun_department: true } },
  own_contact_name: true,
  own_contact_phone: true,
  tbl_data_consents: { select: CONSENT_SELECT, orderBy: [{ dco_create_at: "desc" }, { dco_id: "desc" }] },
  tbl_pets: {
    where: { sta_id: { not: DELETED_STATUS } },
    select: { pet_id: true, pet_name: true, pet_record_number: true, pet_deceased_at: true, sta_id: true },
    orderBy: { pet_name: "asc" },
  },
});

const consentDto = (row) =>
  row && {
    dcoId: row.dco_id,
    policyVersion: row.dco_policy_version,
    acceptedAt: toDateOnly(row.dco_accepted_at),
    method: row.dco_method,
    channels: { email: Boolean(row.dco_channel_email), sms: Boolean(row.dco_channel_sms), whatsapp: Boolean(row.dco_channel_whatsapp) },
    revokedAt: row.dco_revoked_at,
    revokedReason: row.dco_revoked_reason,
    createdAt: row.dco_create_at,
    createdByName: userFullName(row.created_by_user),
    revokedByName: userFullName(row.revoked_by_user),
  };

const listDto = (row) => ({
  ownId: row.own_id,
  documentType: row.own_document_type,
  documentNumber: row.own_document_number,
  name: row.own_name,
  mobile: row.own_mobile,
  email: row.own_email,
  petsCount: row._count.tbl_pets,
  consent: consentDto(currentConsent(row.tbl_data_consents)),
  staId: row.sta_id,
  statusName: STATUS_NAMES[row.sta_id],
  updatedAt: row.own_update_at,
  updatedByName: userFullName(row.updated_by_user),
});

const detailDto = (row) => ({
  ...listDto(row),
  phone: row.own_phone,
  address: row.own_address,
  city: row.own_city,
  // Datos para facturarle a su nombre (ADR-0017, decisión 14).
  personType: row.own_person_type,
  munId: row.mun_id,
  municipalityName: row.tbl_municipalities ? `${row.tbl_municipalities.mun_name} (${row.tbl_municipalities.mun_department})` : null,
  contactName: row.own_contact_name,
  contactPhone: row.own_contact_phone,
  consents: row.tbl_data_consents.map(consentDto),
  pets: row.tbl_pets.map((pet) => ({
    petId: pet.pet_id,
    name: pet.pet_name,
    recordNumber: pet.pet_record_number,
    deceasedAt: toDateOnly(pet.pet_deceased_at),
    staId: pet.sta_id,
  })),
});

/** Búsqueda única: documento, nombre o móvil (ADR-0007, "Frontend"). */
const searchFilter = (search) =>
  search ? { OR: [containsFilter("own_document_number", search), containsFilter("own_name", search), containsFilter("own_mobile", search)] } : null;

const listWhere = ({ search, name, documentNumber }, cliId) =>
  filtersWhere({ cli_id: cliId, sta_id: { not: DELETED_STATUS } }, [
    searchFilter(search),
    containsFilter("own_name", name),
    containsFilter("own_document_number", documentNumber),
  ]);

export const paginationOwners = async ({ staId, sortField, sortOrder, first, rows, page, limit, ...filters }, { cliId }) => {
  const where = listWhere(filters, cliId);
  const orderBy = resolveOrderBy(OWNER_SORT_FIELDS, sortField, sortOrder, "name");
  const [result, statusCounts] = await Promise.all([
    paginate(prisma.tbl_owners, { where: staId ? { AND: [where, { sta_id: staId }] } : where, select: LIST_SELECT, orderBy }, { first, rows, page, limit }),
    countByStatus(prisma.tbl_owners, where),
  ]);
  return { ...result, results: result.results.map(listDto), statusCounts };
};

export const getOwner = async (ownId, { cliId }) => {
  const row = await prisma.tbl_owners.findFirst({ where: { own_id: ownId, cli_id: cliId, sta_id: { not: DELETED_STATUS } }, select: DETAIL_SELECT });
  if (!row) throw notFound(NOT_FOUND);
  return detailDto(row);
};

/** Selector con búsqueda en el servidor (la lista crece): activos más includeId (DEC-018). */
export const getOwnersSelect = async ({ search, includeId }, { cliId }) => {
  const rows = await prisma.tbl_owners.findMany({
    where: {
      cli_id: cliId,
      AND: [
        ...(search ? [searchFilter(search)] : []),
        { OR: [{ sta_id: ACTIVE_STATUS }, ...(includeId ? [{ own_id: includeId, sta_id: { not: DELETED_STATUS } }] : [])] },
      ],
    },
    select: { own_id: true, own_name: true, own_document_type: true, own_document_number: true, sta_id: true },
    orderBy: [{ own_name: "asc" }, { own_id: "asc" }],
    take: MAX_ROWS,
  });
  return rows.map((row) => ({ value: row.own_id, label: `${row.own_name} · ${row.own_document_type} ${row.own_document_number}`, staId: row.sta_id }));
};

const isInScope = (row, ctx) => Boolean(row) && row.sta_id !== DELETED_STATUS && row.cli_id === ctx.cliId;

/** Un duplicado responde con el propietario existente, para que la pantalla ofrezca abrirlo (DEC-036). */
const assertDocumentAvailable = async (tx, data, ctx, exceptId) => {
  const duplicate = await tx.tbl_owners.findFirst({
    where: {
      cli_id: ctx.cliId,
      own_document_type: data.own_document_type,
      own_document_number: data.own_document_number,
      sta_id: { not: DELETED_STATUS },
      ...(exceptId ? { own_id: { not: exceptId } } : {}),
    },
    select: { own_id: true, own_name: true },
  });
  if (duplicate) {
    throw httpError(409, `Ya existe un propietario con ese documento: ${duplicate.own_name}.`, { ownId: duplicate.own_id, name: duplicate.own_name });
  }
};

/** Fecha de aceptación: la dada o hoy de la clínica; nunca futura. */
const acceptedDate = async (acceptedAt, ctx, tx) => {
  const today = await clinicToday(ctx.cliId, tx);
  if (acceptedAt && acceptedAt > today) throw httpError(400, "La fecha de aceptación no puede ser futura.");
  return dateOnlyToDate(acceptedAt || today);
};

const consentData = async (consent, ownId, ctx, tx) => ({
  dco_id: newId(),
  own_id: ownId,
  dco_policy_version: PRIVACY_POLICY_VERSION,
  dco_accepted_at: await acceptedDate(consent.acceptedAt, ctx, tx),
  dco_method: consent.method,
  dco_channel_email: Boolean(consent.channels?.email),
  dco_channel_sms: Boolean(consent.channels?.sms),
  dco_channel_whatsapp: Boolean(consent.channels?.whatsapp),
  dco_create_by: ctx.useId,
});

const consentAuditChanges = (row) => [
  { field: "politica", oldValue: null, newValue: row.dco_policy_version },
  { field: "metodo", oldValue: null, newValue: row.dco_method },
  {
    field: "canales",
    oldValue: null,
    newValue: ["email", "sms", "whatsapp"].filter((channel) => row[`dco_channel_${channel}`]).join(", ") || "ninguno",
  },
];

const idempotencyTarget = {
  model: "tbl_owners",
  keyField: "own_idempotency_key",
  hashField: "own_idempotency_hash",
  ownerField: "own_create_by",
  replay: (row) => ({ message: "Propietario creado.", ownId: row.own_id }),
};

const createOwner = ({ data, consent, ctx, idempotencyKey }) =>
  runIdempotent({
    target: idempotencyTarget,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { ...data, consent },
    execute: (idempotencyData) =>
      withTransaction(async (tx) => {
        await assertDocumentAvailable(tx, data, ctx);
        const ownId = newId();
        await tx.tbl_owners.create({
          data: { own_id: ownId, cli_id: ctx.cliId, ...data, ...idempotencyData, sta_id: ACTIVE_STATUS, own_create_by: ctx.useId, own_update_by: ctx.useId },
        });
        const firstConsent = await consentData(consent, ownId, ctx, tx);
        await tx.tbl_data_consents.create({ data: firstConsent });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.OWNER,
          recordId: ownId,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: diffFields({}, { ...data, sta_id: ACTIVE_STATUS }, AUDITED_FIELDS),
        });
        await writeAudit(tx, { entity: AUDIT_ENTITIES.DATA_CONSENT, recordId: ownId, operation: AUDIT_OPERATIONS.CREATE, ctx, changes: consentAuditChanges(firstConsent) });
        return { message: "Propietario creado.", ownId };
      }),
  });

const updateOwner = ({ ownId, data, ctx }) =>
  withLockedTransaction(
    { PROPIETARIO: ownId },
    async (tx) => {
      const before = await tx.tbl_owners.findUnique({ where: { own_id: ownId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      await assertDocumentAvailable(tx, data, ctx, ownId);
      await tx.tbl_owners.update({ where: { own_id: ownId }, data: { ...data, own_update_by: ctx.useId } });
      const changes = diffFields(before, data, AUDITED_FIELDS);
      if (changes.length) await writeAudit(tx, { entity: AUDIT_ENTITIES.OWNER, recordId: ownId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
      return { message: "Propietario actualizado." };
    },
    { idempotent: true }
  );

/** Crea (ownId ausente, con su primer consentimiento) o edita los datos. `save` no toca el estado. */
export const saveOwner = async ({ ownId, consent, ctx, idempotencyKey, ...input }) => {
  const data = {
    own_document_type: input.documentType,
    own_document_number: input.documentNumber,
    own_name: input.name,
    own_mobile: input.mobile,
    own_email: input.email || null,
    own_phone: input.phone || null,
    own_address: input.address || null,
    own_city: input.city || null,
    own_person_type: input.personType || null,
    mun_id: input.munId || null,
    own_contact_name: input.contactName || null,
    own_contact_phone: input.contactPhone || null,
  };
  if (ownId) return updateOwner({ ownId, data, ctx });
  if (!consent) throw httpError(400, "El consentimiento de datos es obligatorio para crear el propietario.");
  return createOwner({ data, consent, ctx, idempotencyKey });
};

/** Registra un consentimiento nuevo (cambio de canales o renovación); el anterior queda como historia. */
export const saveConsent = ({ ownId, consent, ctx }) =>
  withLockedTransaction({ PROPIETARIO: ownId }, async (tx) => {
    const owner = await tx.tbl_owners.findUnique({ where: { own_id: ownId }, select: { cli_id: true, sta_id: true } });
    if (!isInScope(owner, ctx)) throw notFound(NOT_FOUND);
    const row = await consentData(consent, ownId, ctx, tx);
    await tx.tbl_data_consents.create({ data: row });
    await writeAudit(tx, { entity: AUDIT_ENTITIES.DATA_CONSENT, recordId: ownId, operation: AUDIT_OPERATIONS.CREATE, ctx, changes: consentAuditChanges(row) });
    return { message: "Consentimiento registrado.", dcoId: row.dco_id };
  });

/** Revoca todo lo vigente: deja de autorizar el contacto por todos los canales (ADR-0007). */
export const revokeConsent = ({ ownId, reason, ctx }) =>
  withLockedTransaction(
    { PROPIETARIO: ownId },
    async (tx) => {
      const owner = await tx.tbl_owners.findUnique({ where: { own_id: ownId }, select: { cli_id: true, sta_id: true } });
      if (!isInScope(owner, ctx)) throw notFound(NOT_FOUND);
      const { count } = await tx.tbl_data_consents.updateMany({
        where: { own_id: ownId, dco_revoked_at: null },
        data: { dco_revoked_at: new Date(), dco_revoked_reason: reason, dco_revoked_by: ctx.useId },
      });
      if (count === 0) return { message: "El propietario no tenía un consentimiento vigente." };
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.DATA_CONSENT,
        recordId: ownId,
        operation: AUDIT_OPERATIONS.REVOKE,
        ctx,
        changes: [{ field: "motivo", oldValue: null, newValue: reason }],
      });
      return { message: "Consentimiento revocado." };
    },
    { idempotent: true }
  );

export const changeStatusOwner = ({ ownId, staId, ctx }) =>
  withLockedTransaction(
    { PROPIETARIO: ownId },
    async (tx) => {
      const before = await tx.tbl_owners.findUnique({ where: { own_id: ownId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      if (before.sta_id === staId) return { message: "El propietario ya tenía ese estado." };
      await tx.tbl_owners.update({ where: { own_id: ownId }, data: { sta_id: staId, own_update_by: ctx.useId } });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.OWNER,
        recordId: ownId,
        operation: AUDIT_OPERATIONS.CHANGE_STATUS,
        ctx,
        changes: diffFields(before, { sta_id: staId }, AUDITED_FIELDS),
      });
      return { message: staId === ACTIVE_STATUS ? "Propietario activado." : "Propietario desactivado." };
    },
    { idempotent: true }
  );

/** Eliminación lógica (DEC-006), solo sin mascotas (ADR-0007, decisión 6). */
export const deleteOwner = ({ ownId, ctx }) =>
  withLockedTransaction({ PROPIETARIO: ownId }, async (tx) => {
    const before = await tx.tbl_owners.findUnique({ where: { own_id: ownId } });
    if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
    const pets = await tx.tbl_pets.count({ where: { cli_id: ctx.cliId, own_id: ownId, sta_id: { not: DELETED_STATUS } } });
    if (pets > 0) throw httpError(409, `No se puede eliminar el propietario: tiene ${pets} ${pets === 1 ? "mascota" : "mascotas"}. Puedes desactivarlo.`);
    await tx.tbl_owners.update({
      where: { own_id: ownId },
      data: { sta_id: DELETED_STATUS, own_delete_by: ctx.useId, own_delete_at: new Date(), own_update_by: ctx.useId },
    });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.OWNER,
      recordId: ownId,
      operation: AUDIT_OPERATIONS.DELETE,
      ctx,
      changes: diffFields(before, { sta_id: DELETED_STATUS }, AUDITED_FIELDS),
    });
    return { message: "Propietario eliminado." };
  });
