// Vacunación (ADR-0011): subtipo VACCINATION de la historia clínica. Usa las funciones de la base
// (ADR-0009) dentro de su propia transacción (CROSS_MODULE_OPERATION, regla 2): registrar (el auxiliar
// nombra al veterinario responsable), editar mientras está abierta, cerrar (firma) y corregir con
// motivo. La próxima dosis la sugiere el servidor y la decide el veterinario. Siempre con el
// alcance de clínica (cli_id de la sesión, ctx.cliId).
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { dateOnlyToDate, todayInTimezone, toDateOnly } from "../../../common/utils/date.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { createClinicalRecord, findLockedRecord, getClinicalRecord, transitionClinicalRecord } from "../clinicalRecords/clinicalRecords.service.js";
import {
  assertResponsibleVet,
  assertStateAllows,
  columnChanges,
  historyIdempotencyTarget,
  RECORD_STATES,
  RECORD_TYPES,
} from "../clinicalRecords/clinicalRecordsTerms.js";
import { dateProblem, suggestedNextDose, VACCINATION_FIELDS, vaccineFitsSpecies } from "./vaccinationsTerms.js";

const NOT_FOUND = "No se encontró la vacunación.";

/** Columnas del subtipo desde lo que llega de la API (ya validado y saneado). */
export const vaccinationColumns = (input) =>
  Object.fromEntries(
    VACCINATION_FIELDS.map(({ field, column, type }) => {
      const value = input[field];
      if (value === undefined || value === null || value === "") return [column, null];
      if (type === "date") return [column, dateOnlyToDate(value)];
      if (type === "text") return [column, String(value).trim() || null];
      return [column, value];
    })
  );

const vaccinationDto = (row) => ({
  ...Object.fromEntries(
    VACCINATION_FIELDS.map(({ field, column, type }) => [field, type === "date" ? toDateOnly(row?.[column] ?? null) : (row?.[column] ?? null)])
  ),
  vaccineName: row?.tbl_vaccines?.vcn_name ?? row?.vac_vaccine_other ?? null,
});

/** Día de atención en la hora de la clínica ("AAAA-MM-DD"). */
const attendedDayOf = async (client, attendedAt, ctx) => {
  const clinic = await client.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } });
  return todayInTimezone(clinic?.cli_timezone ?? "UTC", new Date(attendedAt));
};

/**
 * Reglas del contenido contra la BD: vacuna del catálogo o escrita (una de las dos); la del catálogo,
 * de la clínica, activa y para la especie de la mascota (solo si cambió, para no bloquear la edición
 * de una vacuna que se inactivó después); lote no vencido y próxima dosis posterior a la atención.
 */
const assertContent = async (tx, columns, { petId, attendedAt, before }, ctx) => {
  if (Boolean(columns.vcn_id) === Boolean(columns.vac_vaccine_other)) {
    throw httpError(400, "Elige la vacuna del catálogo o escribe su nombre: una de las dos.");
  }
  if (columns.vcn_id && columns.vcn_id !== before?.vcn_id) {
    const vaccine = await tx.tbl_vaccines.findUnique({ where: { vcn_id: columns.vcn_id }, select: { cli_id: true, sta_id: true, spe_id: true } });
    if (!vaccine || vaccine.cli_id !== ctx.cliId || vaccine.sta_id !== ACTIVE_STATUS) throw httpError(400, "La vacuna no existe o está inactiva.");
    const pet = await tx.tbl_pets.findUnique({ where: { pet_id: petId }, select: { spe_id: true } });
    if (!vaccineFitsSpecies(vaccine, pet?.spe_id ?? null)) throw httpError(400, "La vacuna no es para la especie de la mascota.");
  }
  const problem = dateProblem({ lotExpiry: toDateOnly(columns.vac_lot_expiry), nextDoseDate: toDateOnly(columns.vac_next_dose_date) }, await attendedDayOf(tx, attendedAt, ctx));
  if (problem) throw httpError(400, problem);
};

/** Registro base ya bloqueado, de tipo vacunación, con su subtipo. */
const loadLockedVaccination = async (tx, clrId, ctx) => {
  const record = await findLockedRecord(tx, clrId, ctx);
  if (record.clr_type !== RECORD_TYPES.VACCINATION) throw notFound(NOT_FOUND);
  const vaccination = await tx.tbl_vaccinations.findUnique({ where: { clr_id: clrId } });
  return { record, vaccination };
};

const audit = (tx, clrId, ctx, changes) =>
  changes.length ? writeAudit(tx, { entity: AUDIT_ENTITIES.CLINICAL_RECORD, recordId: clrId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes }) : null;

const CREATE_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinical_records",
  keyField: "clr_idempotency_key",
  hashField: "clr_idempotency_hash",
  ownerField: "clr_create_by",
  replay: (row) => ({ message: "Vacunación registrada.", clrId: row.clr_id }),
});

/**
 * Crea el registro base y la vacunación dentro de un `tx` que ya bloqueó la MASCOTA. Lo usan registrar
 * una vacunación y atender una cita (ADR-0013), dueña de su transacción. Devuelve el clrId.
 */
export const insertVaccination = async (tx, { petId, vetId, attendedAt, columns }, ctx, idempotencyData = {}) => {
  const clrId = await createClinicalRecord(tx, { petId, type: RECORD_TYPES.VACCINATION, attendedAt, vetId }, ctx, idempotencyData);
  await assertContent(tx, columns, { petId, attendedAt }, ctx);
  await tx.tbl_vaccinations.create({ data: { clr_id: clrId, clr_type: RECORD_TYPES.VACCINATION, ...columns } });
  await audit(tx, clrId, ctx, columnChanges(VACCINATION_FIELDS, null, columns));
  return clrId;
};

const createVaccination = ({ petId, vetId, attendedAt, columns, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CREATE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { petId, vetId, attendedAt, columns },
    // ADR-0009, decisión 6: crear bloquea la mascota para validar el fallecimiento bajo bloqueo.
    execute: (idempotencyData) =>
      withLockedTransaction({ MASCOTA: petId }, async (tx) => {
        // "Ahora" se fija aquí y no en el contenido de la clave: el reintento sin fecha es la misma petición.
        const attendedNow = attendedAt || new Date().toISOString();
        const clrId = await insertVaccination(tx, { petId, vetId, attendedAt: attendedNow, columns }, ctx, idempotencyData);
        return { message: "Vacunación registrada.", clrId };
      }),
  });

const updateOpenVaccination = ({ clrId, columns, ctx }) =>
  withLockedTransaction(
    { REGISTRO_CLINICO: clrId },
    async (tx) => {
      const { record, vaccination } = await loadLockedVaccination(tx, clrId, ctx);
      assertStateAllows("edit", record.clr_state);
      assertResponsibleVet(record, ctx, "editar", "la vacunación");
      await assertContent(tx, columns, { petId: record.pet_id, attendedAt: record.clr_attended_at, before: vaccination }, ctx);
      const changes = columnChanges(VACCINATION_FIELDS, vaccination, columns);
      if (changes.length === 0) return { message: "No había cambios." };
      await tx.tbl_vaccinations.update({ where: { clr_id: clrId }, data: columns });
      await tx.tbl_clinical_records.update({ where: { clr_id: clrId }, data: { clr_update_by: ctx.useId } });
      await audit(tx, clrId, ctx, changes);
      return { message: "Vacunación guardada." };
    },
    { idempotent: true }
  );

/**
 * Registra (clrId ausente) o edita una vacunación abierta. Al registrar, el responsable es `vetId`
 * o quien registra (el auxiliar nombra al veterinario), y la aplicación es `attendedAt` o ahora.
 */
export const saveVaccination = async ({ clrId, petId, vetId, attendedAt, ctx, idempotencyKey, ...input }) => {
  const columns = vaccinationColumns(input);
  if (clrId) return updateOpenVaccination({ clrId, columns, ctx });
  return createVaccination({ petId, vetId: vetId || ctx.useId, attendedAt: attendedAt || null, columns, ctx, idempotencyKey });
};

/** Cierra (firma) la vacunación: el veterinario responsable con tarjeta profesional (DOM-09). */
export const closeVaccination = ({ clrId, ctx, idempotencyKey }) =>
  runIdempotent({
    target: historyIdempotencyTarget("Vacunación cerrada."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "close" },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record } = await loadLockedVaccination(tx, clrId, ctx);
        await transitionClinicalRecord(tx, record, "close", ctx, { historyIdempotency });
        return { message: "Vacunación cerrada." };
      }),
  });

/** Corrige una vacunación cerrada (DOM-02): el responsable, con motivo, y algo tiene que cambiar. */
export const correctVaccination = ({ clrId, correctionReason, ctx, idempotencyKey, ...input }) => {
  const columns = vaccinationColumns(input);
  return runIdempotent({
    target: historyIdempotencyTarget("Vacunación corregida."),
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { clrId, action: "correct", correctionReason, columns },
    execute: (historyIdempotency) =>
      withLockedTransaction({ REGISTRO_CLINICO: clrId }, async (tx) => {
        const { record, vaccination } = await loadLockedVaccination(tx, clrId, ctx);
        const changes = columnChanges(VACCINATION_FIELDS, vaccination, columns);
        if (record.clr_state === RECORD_STATES.CLOSED) {
          assertResponsibleVet(record, ctx, "corregir", "la vacunación");
          if (changes.length === 0) throw httpError(400, "No hay cambios para corregir.");
          await assertContent(tx, columns, { petId: record.pet_id, attendedAt: record.clr_attended_at, before: vaccination }, ctx);
        }
        // La transición verifica el estado (solo CLOSED) y el motivo; después se escribe el subtipo.
        await transitionClinicalRecord(tx, record, "correct", ctx, { reason: correctionReason, changes, historyIdempotency });
        await tx.tbl_vaccinations.update({ where: { clr_id: clrId }, data: columns });
        return { message: "Vacunación corregida." };
      }),
  });
};

/** Detalle: la base (estado, historial, cambios, acciones) más el contenido de la vacunación. */
export const getVaccination = async (clrId, ctx) => {
  const base = await getClinicalRecord(clrId, ctx);
  if (base.type !== RECORD_TYPES.VACCINATION) throw notFound(NOT_FOUND);
  const vaccination = await prisma.tbl_vaccinations.findUnique({ where: { clr_id: clrId }, include: { tbl_vaccines: { select: { vcn_name: true } } } });
  return { ...base, vaccination: vaccinationDto(vaccination) };
};

/** Próxima dosis sugerida para una vacuna del catálogo y un momento de aplicación (por defecto, ahora). */
export const previewNextDose = async ({ vaccineId, attendedAt }, ctx) => {
  const vaccine = await prisma.tbl_vaccines.findFirst({ where: { vcn_id: vaccineId, cli_id: ctx.cliId }, select: { vcn_booster_days: true } });
  if (!vaccine) throw notFound("No se encontró la vacuna.");
  const attendedDay = await attendedDayOf(prisma, attendedAt || new Date().toISOString(), ctx);
  return { boosterDays: vaccine.vcn_booster_days ?? null, nextDoseDate: suggestedNextDose(attendedDay, vaccine.vcn_booster_days) };
};

/**
 * Carnet de vacunas (ADR-0011, decisión 6): vacunaciones cerradas de la mascota, de la más reciente a
 * la más vieja, con la próxima dosis.
 */
export const getPetVaccinations = async (petId, ctx) => {
  const rows = await prisma.tbl_clinical_records.findMany({
    where: { cli_id: ctx.cliId, pet_id: petId, clr_type: RECORD_TYPES.VACCINATION, clr_state: RECORD_STATES.CLOSED },
    select: {
      clr_id: true,
      clr_attended_at: true,
      vet_user: USER_NAME_SELECT,
      tbl_vaccinations: { include: { tbl_vaccines: { select: { vcn_name: true } } } },
    },
    orderBy: [{ clr_attended_at: "desc" }, { clr_id: "desc" }],
    take: 200,
  });
  return rows.map((row) => {
    const vaccination = vaccinationDto(row.tbl_vaccinations);
    return {
      clrId: row.clr_id,
      attendedAt: row.clr_attended_at,
      vetName: userFullName(row.vet_user),
      vaccineName: vaccination.vaccineName,
      laboratory: vaccination.laboratory,
      lot: vaccination.lot,
      nextDoseDate: vaccination.nextDoseDate,
    };
  });
};
