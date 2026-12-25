// Mascotas (ADR-0008): CRUD complejo con alcance de clínica (cli_id de la sesión, ctx.cliId). Un
// propietario por mascota (FK compuesta, DOM-01); número de historia consecutivo por clínica bajo el
// bloqueo de la clínica (DOM-11); especie del catálogo o en texto y raza de esa especie (DOM-07);
// la edad aproximada la convierte el servidor en fecha estimada (DOMAIN_STANDARD, "Fechas").
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS, STATUS_NAMES } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, diffFields, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { containsFilter, countByStatus, filtersWhere, idFilter, paginate, resolveOrderBy } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { dateOnlyToDate, toDateOnly } from "../../../common/utils/date.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { ageBetween, estimateBirthDate } from "./petsTerms.js";

const NOT_FOUND = "No se encontró la mascota.";
// Cambio de propietario, fallecimiento y estado: bitácora funcional (ADR-0008, "Auditoría").
const AUDITED_FIELDS = ["own_id", "pet_name", "pet_deceased_at", "sta_id"];

export const PET_SORT_FIELDS = Object.freeze({
  name: (dir) => [{ pet_name: dir }, { pet_id: "asc" }],
  recordNumber: (dir) => [{ pet_record_number: dir }],
  owner: (dir) => [{ tbl_owners: { own_name: dir } }, { pet_id: "asc" }],
  status: (dir) => [{ sta_id: dir }, { pet_id: "asc" }],
  updatedAt: (dir) => [{ pet_update_at: dir }, { pet_id: "asc" }],
});

const PET_SELECT = Object.freeze({
  pet_id: true,
  own_id: true,
  pet_record_number: true,
  pet_name: true,
  spe_id: true,
  pet_species_other: true,
  bre_id: true,
  pet_breed_other: true,
  pet_sex: true,
  pet_reproductive_status: true,
  pet_birth_date: true,
  pet_birth_date_estimated: true,
  pet_color: true,
  pet_microchip: true,
  pet_temperament: true,
  pet_diet: true,
  pet_deceased_at: true,
  att_id_photo: true,
  sta_id: true,
  pet_update_at: true,
  updated_by_user: USER_NAME_SELECT,
  tbl_owners: { select: { own_name: true, own_mobile: true, own_document_type: true, own_document_number: true } },
  tbl_species: { select: { spe_name: true } },
  tbl_breeds: { select: { bre_name: true } },
});

const toDto = (row, today) => {
  const birthDate = toDateOnly(row.pet_birth_date);
  const deceasedAt = toDateOnly(row.pet_deceased_at);
  return {
    petId: row.pet_id,
    recordNumber: row.pet_record_number,
    name: row.pet_name,
    ownId: row.own_id,
    ownerName: row.tbl_owners?.own_name ?? null,
    ownerMobile: row.tbl_owners?.own_mobile ?? null,
    ownerDocument: row.tbl_owners ? `${row.tbl_owners.own_document_type} ${row.tbl_owners.own_document_number}` : null,
    speId: row.spe_id,
    speciesOther: row.pet_species_other,
    speciesName: row.tbl_species?.spe_name ?? row.pet_species_other,
    breId: row.bre_id,
    breedOther: row.pet_breed_other,
    breedName: row.tbl_breeds?.bre_name ?? row.pet_breed_other,
    sex: row.pet_sex,
    reproductiveStatus: row.pet_reproductive_status,
    birthDate,
    birthDateEstimated: Boolean(row.pet_birth_date_estimated),
    // Edad calculada en el servidor con el "hoy" de la clínica; la de una mascota fallecida se detiene.
    age: ageBetween(birthDate, deceasedAt ?? today),
    color: row.pet_color,
    microchip: row.pet_microchip,
    temperament: row.pet_temperament,
    diet: row.pet_diet,
    deceasedAt,
    // Foto vigente (ADR-0020): el cliente la pide a get_pet_photo; el id sirve para refrescarla.
    photoAttId: row.att_id_photo ?? null,
    staId: row.sta_id,
    statusName: STATUS_NAMES[row.sta_id],
    updatedAt: row.pet_update_at,
    updatedByName: userFullName(row.updated_by_user),
  };
};

/** Búsqueda única: nombre, número de historia, microchip o propietario (ADR-0008, "Frontend"). */
const searchFilter = (search) => {
  if (!search) return null;
  const text = String(search).trim().replace(/^#/, "");
  return {
    OR: [
      containsFilter("pet_name", text),
      containsFilter("pet_microchip", text),
      { tbl_owners: containsFilter("own_name", text) },
      ...(/^\d{1,9}$/.test(text) ? [{ pet_record_number: Number(text) }] : []),
    ],
  };
};

const listWhere = ({ search, ownId, speId }, cliId) =>
  filtersWhere({ cli_id: cliId, sta_id: { not: DELETED_STATUS } }, [searchFilter(search), idFilter("own_id", ownId), idFilter("spe_id", speId)]);

export const paginationPets = async ({ staId, sortField, sortOrder, first, rows, page, limit, ...filters }, { cliId }) => {
  const where = listWhere(filters, cliId);
  const orderBy = resolveOrderBy(PET_SORT_FIELDS, sortField, sortOrder, "name");
  const [result, statusCounts, today] = await Promise.all([
    paginate(prisma.tbl_pets, { where: staId ? { AND: [where, { sta_id: staId }] } : where, select: PET_SELECT, orderBy }, { first, rows, page, limit }),
    countByStatus(prisma.tbl_pets, where),
    clinicToday(cliId),
  ]);
  return { ...result, results: result.results.map((row) => toDto(row, today)), statusCounts };
};

export const getPet = async (petId, { cliId }) => {
  const [row, today] = await Promise.all([
    prisma.tbl_pets.findFirst({ where: { pet_id: petId, cli_id: cliId, sta_id: { not: DELETED_STATUS } }, select: PET_SELECT }),
    clinicToday(cliId),
  ]);
  if (!row) throw notFound(NOT_FOUND);
  return toDto(row, today);
};

const isInScope = (row, ctx) => Boolean(row) && row.sta_id !== DELETED_STATUS && row.cli_id === ctx.cliId;

/** El propietario es de la clínica y está activo, o es el que la mascota ya tenía (DEC-019). */
const assertOwnerAssignable = async (tx, ownId, currentOwnId, ctx) => {
  const owner = await tx.tbl_owners.findUnique({ where: { own_id: ownId }, select: { cli_id: true, sta_id: true } });
  if (!isInScope(owner, ctx)) throw httpError(400, "El propietario seleccionado no existe.");
  if (owner.sta_id !== ACTIVE_STATUS && ownId !== currentOwnId) throw httpError(400, "El propietario seleccionado está inactivo.");
};

/** Especie y raza del catálogo: activas (o las que ya tenía) y la raza de esa especie (DOM-07). */
const assertCatalogAssignable = async (tx, data, before) => {
  if (data.spe_id) {
    const species = await tx.tbl_species.findUnique({ where: { spe_id: data.spe_id }, select: { sta_id: true } });
    if (!species || species.sta_id === DELETED_STATUS) throw httpError(400, "La especie seleccionada no existe.");
    if (species.sta_id !== ACTIVE_STATUS && data.spe_id !== before?.spe_id) throw httpError(400, "La especie seleccionada está inactiva.");
  }
  if (data.bre_id) {
    const breed = await tx.tbl_breeds.findUnique({ where: { bre_id: data.bre_id }, select: { sta_id: true, spe_id: true } });
    if (!breed || breed.sta_id === DELETED_STATUS) throw httpError(400, "La raza seleccionada no existe.");
    if (breed.spe_id !== data.spe_id) throw httpError(400, "La raza no es de la especie elegida.");
    if (breed.sta_id !== ACTIVE_STATUS && data.bre_id !== before?.bre_id) throw httpError(400, "La raza seleccionada está inactiva.");
  }
};

const assertMicrochipAvailable = async (tx, microchip, ctx, exceptId) => {
  if (!microchip) return;
  const duplicate = await tx.tbl_pets.findFirst({
    where: { cli_id: ctx.cliId, pet_microchip: microchip, sta_id: { not: DELETED_STATUS }, ...(exceptId ? { pet_id: { not: exceptId } } : {}) },
    select: { pet_id: true, pet_name: true, pet_record_number: true },
  });
  if (duplicate) {
    throw httpError(409, `El microchip ya está registrado en ${duplicate.pet_name} (historia ${duplicate.pet_record_number}).`, { petId: duplicate.pet_id });
  }
};

/** Fecha de nacimiento exacta, o estimada desde la edad aproximada; nunca futura. */
const resolveBirth = ({ birthDate, approxYears, approxMonths }, today, before) => {
  if (birthDate) {
    if (birthDate > today) throw httpError(400, "La fecha de nacimiento no puede ser futura.");
    // La misma fecha que ya tenía conserva si era estimada: editar otro dato no la vuelve exacta.
    const unchanged = before && toDateOnly(before.pet_birth_date) === birthDate;
    return { pet_birth_date: dateOnlyToDate(birthDate), pet_birth_date_estimated: unchanged ? before.pet_birth_date_estimated : false };
  }
  if (approxYears != null || approxMonths != null) {
    return { pet_birth_date: dateOnlyToDate(estimateBirthDate(today, approxYears ?? 0, approxMonths ?? 0)), pet_birth_date_estimated: true };
  }
  return { pet_birth_date: null, pet_birth_date_estimated: false };
};

const catalogLocks = (data) => ({ ...(data.spe_id ? { ESPECIE: data.spe_id } : {}), ...(data.bre_id ? { RAZA: data.bre_id } : {}) });

const idempotencyTarget = {
  model: "tbl_pets",
  keyField: "pet_idempotency_key",
  hashField: "pet_idempotency_hash",
  ownerField: "pet_create_by",
  replay: (row) => ({ message: "Mascota creada.", petId: row.pet_id, recordNumber: row.pet_record_number }),
};

const createPet = ({ data, birth, ctx, idempotencyKey }) =>
  runIdempotent({
    target: idempotencyTarget,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { ...data, ...birth },
    // La clínica se bloquea para el consecutivo (DOM-11): crear mascotas se serializa por clínica.
    execute: (idempotencyData) =>
      withLockedTransaction({ CLINICA: ctx.cliId, PROPIETARIO: data.own_id, ...catalogLocks(data) }, async (tx) => {
        await assertOwnerAssignable(tx, data.own_id, null, ctx);
        await assertCatalogAssignable(tx, data, null);
        await assertMicrochipAvailable(tx, data.pet_microchip, ctx);
        const today = await clinicToday(ctx.cliId, tx);
        const birthData = resolveBirth(birth, today, null);
        const last = await tx.tbl_pets.aggregate({ where: { cli_id: ctx.cliId }, _max: { pet_record_number: true } });
        const recordNumber = (last._max.pet_record_number ?? 0) + 1;
        const petId = newId();
        await tx.tbl_pets.create({
          data: {
            pet_id: petId,
            cli_id: ctx.cliId,
            pet_record_number: recordNumber,
            ...data,
            ...birthData,
            ...idempotencyData,
            sta_id: ACTIVE_STATUS,
            pet_create_by: ctx.useId,
            pet_update_by: ctx.useId,
          },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.PET,
          recordId: petId,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: diffFields({}, { ...data, sta_id: ACTIVE_STATUS }, AUDITED_FIELDS),
        });
        return { message: "Mascota creada.", petId, recordNumber };
      }),
  });

const updatePet = ({ petId, data, birth, ctx }) =>
  withLockedTransaction(
    { PROPIETARIO: data.own_id, MASCOTA: petId, ...catalogLocks(data) },
    async (tx) => {
      const before = await tx.tbl_pets.findUnique({ where: { pet_id: petId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      await assertOwnerAssignable(tx, data.own_id, before.own_id, ctx);
      await assertCatalogAssignable(tx, data, before);
      await assertMicrochipAvailable(tx, data.pet_microchip, ctx, petId);
      const today = await clinicToday(ctx.cliId, tx);
      const birthData = resolveBirth(birth, today, before);
      const deceasedAt = toDateOnly(before.pet_deceased_at);
      if (deceasedAt && birthData.pet_birth_date && toDateOnly(birthData.pet_birth_date) > deceasedAt) {
        throw httpError(400, "La fecha de nacimiento no puede ser posterior al fallecimiento.");
      }
      await tx.tbl_pets.update({ where: { pet_id: petId }, data: { ...data, ...birthData, pet_update_by: ctx.useId } });
      const changes = diffFields(before, data, AUDITED_FIELDS);
      if (changes.length) await writeAudit(tx, { entity: AUDIT_ENTITIES.PET, recordId: petId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes });
      return { message: before.own_id === data.own_id ? "Mascota actualizada." : "Mascota actualizada con su nuevo propietario." };
    },
    { idempotent: true }
  );

/** Crea (petId ausente) o edita. `save` no toca el estado ni el fallecimiento. */
export const savePet = ({ petId, ctx, idempotencyKey, ...input }) => {
  const data = {
    own_id: input.ownId,
    pet_name: input.name,
    spe_id: input.speId || null,
    pet_species_other: input.speId ? null : input.speciesOther || null,
    bre_id: input.breId || null,
    pet_breed_other: input.breId ? null : input.breedOther || null,
    pet_sex: input.sex || "UNKNOWN",
    pet_reproductive_status: input.reproductiveStatus || "UNKNOWN",
    pet_color: input.color || null,
    pet_microchip: input.microchip || null,
    pet_temperament: input.temperament || null,
    pet_diet: input.diet || null,
  };
  const birth = { birthDate: input.birthDate || null, approxYears: input.approxYears ?? null, approxMonths: input.approxMonths ?? null };
  return petId ? updatePet({ petId, data, birth, ctx }) : createPet({ data, birth, ctx, idempotencyKey });
};

/** Registra (o corrige, o quita) la fecha de fallecimiento: no futura ni anterior al nacimiento (DOM-10). */
export const setDeceasedPet = ({ petId, deceasedAt, ctx }) =>
  withLockedTransaction(
    { MASCOTA: petId },
    async (tx) => {
      const before = await tx.tbl_pets.findUnique({ where: { pet_id: petId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      if (deceasedAt) {
        const today = await clinicToday(ctx.cliId, tx);
        if (deceasedAt > today) throw httpError(400, "La fecha de fallecimiento no puede ser futura.");
        const birthDate = toDateOnly(before.pet_birth_date);
        if (birthDate && deceasedAt < birthDate) throw httpError(400, "La fecha de fallecimiento no puede ser anterior al nacimiento.");
      }
      if (toDateOnly(before.pet_deceased_at) === (deceasedAt || null)) return { message: "La mascota ya tenía esa fecha." };
      const update = { pet_deceased_at: dateOnlyToDate(deceasedAt) };
      await tx.tbl_pets.update({ where: { pet_id: petId }, data: { ...update, pet_update_by: ctx.useId } });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.PET,
        recordId: petId,
        operation: AUDIT_OPERATIONS.UPDATE,
        ctx,
        changes: [{ field: "pet_deceased_at", oldValue: toDateOnly(before.pet_deceased_at), newValue: deceasedAt || null }],
      });
      return { message: deceasedAt ? "Fallecimiento registrado." : "Se quitó la fecha de fallecimiento." };
    },
    { idempotent: true }
  );

export const changeStatusPet = ({ petId, staId, ctx }) =>
  withLockedTransaction(
    { MASCOTA: petId },
    async (tx) => {
      const before = await tx.tbl_pets.findUnique({ where: { pet_id: petId } });
      if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
      if (before.sta_id === staId) return { message: "La mascota ya tenía ese estado." };
      await tx.tbl_pets.update({ where: { pet_id: petId }, data: { sta_id: staId, pet_update_by: ctx.useId } });
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.PET,
        recordId: petId,
        operation: AUDIT_OPERATIONS.CHANGE_STATUS,
        ctx,
        changes: diffFields(before, { sta_id: staId }, AUDITED_FIELDS),
      });
      return { message: staId === ACTIVE_STATUS ? "Mascota activada." : "Mascota desactivada." };
    },
    { idempotent: true }
  );

/**
 * Eliminación lógica (DEC-006). ADR-0008, decisión 10: solo sin registros clínicos ni citas (las
 * citas llegan con ADR-0013, que agrega aquí su conteo). Los anulados también cuentan: son historia.
 */
export const deletePet = ({ petId, ctx }) =>
  withLockedTransaction({ MASCOTA: petId }, async (tx) => {
    const before = await tx.tbl_pets.findUnique({ where: { pet_id: petId } });
    if (!isInScope(before, ctx)) throw notFound(NOT_FOUND);
    const records = await tx.tbl_clinical_records.count({ where: { cli_id: ctx.cliId, pet_id: petId } });
    if (records > 0) throw httpError(409, `No se puede eliminar la mascota: tiene ${records} ${records === 1 ? "registro clínico" : "registros clínicos"}. Puedes desactivarla.`);
    await tx.tbl_pets.update({
      where: { pet_id: petId },
      data: { sta_id: DELETED_STATUS, pet_delete_by: ctx.useId, pet_delete_at: new Date(), pet_update_by: ctx.useId },
    });
    await writeAudit(tx, {
      entity: AUDIT_ENTITIES.PET,
      recordId: petId,
      operation: AUDIT_OPERATIONS.DELETE,
      ctx,
      changes: diffFields(before, { sta_id: DELETED_STATUS }, AUDITED_FIELDS),
    });
    return { message: "Mascota eliminada." };
  });
