// Horario de atención y disponibilidad (ADR-0019). La clínica declara su horario semanal (con el día 8
// para los festivos de Colombia) y sus cierres; cada veterinario, su horario propio (si no tiene, el de la
// clínica) y sus ausencias. La agenda pregunta aquí si una cita cabe (assertWithinSchedule, DOM-29) dentro
// de la transacción que ya bloqueó al veterinario. Alcance de clínica en todo (ctx.cliId).
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS, DELETED_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction, withTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { clinicToday } from "../../../common/services/clinicCalendar.service.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { addDaysToDateOnly, dateOnlyToDate, toDateOnly, zonedParts, zonedToUtc } from "../../../common/utils/date.utils.js";
import { colombianHolidayOn, colombianHolidays } from "../../../common/utils/colombianHolidays.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { ACTIVE_STATES } from "../appointments/appointmentsTerms.js";
import {
  columnToTime,
  DAY_MINUTES,
  dateLabel,
  DEFAULT_CLINIC_HOURS,
  freeSlots,
  HOLIDAY_WEEKDAY,
  hoursProblem,
  hoursSummary,
  MAX_ABSENCE_DAYS,
  minutesToTime,
  openRanges,
  rangesForDay,
  scheduleProblem,
  timeLabel,
  timeToColumn,
  toMinutes,
  weekdayOf,
} from "./schedulesTerms.js";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const OUT_OF_SCHEDULE_DAYS = 120;
const OUT_OF_SCHEDULE_LIMIT = 50;

/** Minutos del día local de un instante, recortado al día [dayStart, dayEnd). */
const minuteInDay = (instant, { dayStart, dayEnd, timezone }) => {
  if (instant <= dayStart) return 0;
  if (instant >= dayEnd) return DAY_MINUTES;
  return zonedParts(instant, timezone).minutes;
};

const clinicTimezone = async (client, ctx) =>
  (await client.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_timezone: true } }))?.cli_timezone ?? "UTC";

const toHours = (rows, prefix) =>
  rows.map((row) => ({ weekday: row[`${prefix}_weekday`], open: columnToTime(row[`${prefix}_open`]), close: columnToTime(row[`${prefix}_close`]) }));

const trimmed = (value) => String(value ?? "").trim();

/**
 * Veterinario activo de la clínica con tarjeta profesional; devuelve su nombre. Aquí el veterinario es
 * el objeto de la operación: uno de otra clínica responde 404, como cualquier id ajeno.
 */
const loadVet = async (client, vetId, ctx) => {
  const vet = await client.tbl_users.findUnique({ where: { use_id: vetId }, select: { cli_id: true, sta_id: true, use_professional_card: true, ...USER_NAME_SELECT.select } });
  if (!vet || vet.cli_id !== ctx.cliId || vet.sta_id === DELETED_STATUS) throw notFound("No se encontró el veterinario.");
  if (vet.sta_id !== ACTIVE_STATUS || !vet.use_professional_card) throw httpError(400, "El veterinario está inactivo o no tiene tarjeta profesional.");
  return userFullName(vet);
};

/** Solo quien puede editar a cualquier veterinario cambia el horario o las ausencias de otro. */
const assertCanEditVet = (vetId, ctx, canEditAnyVet) => {
  if (!canEditAnyVet && vetId !== ctx.useId) throw httpError(403, "Solo puedes cambiar tu propio horario y tus ausencias.");
};

/**
 * Todo lo que decide si una cita cabe un día para un veterinario: tramos de la clínica (del día 8 si es
 * festivo), los del veterinario (null si usa el de la clínica), cierres y ausencias en minutos del día.
 */
const loadDay = async (client, { vetId, date, timezone }, ctx) => {
  const weekday = weekdayOf(date);
  const holiday = colombianHolidayOn(date);
  const dayKey = holiday ? HOLIDAY_WEEKDAY : weekday;
  const dayStart = zonedToUtc(date, 0, timezone);
  const dayEnd = zonedToUtc(addDaysToDateOnly(date, 1), 0, timezone);
  const [clinicRows, vetRows, closureRows, absenceRows] = await Promise.all([
    client.tbl_clinic_hours.findMany({ where: { cli_id: ctx.cliId }, select: { chr_weekday: true, chr_open: true, chr_close: true } }),
    client.tbl_vet_hours.findMany({ where: { cli_id: ctx.cliId, use_id_vet: vetId }, select: { vhr_weekday: true, vhr_open: true, vhr_close: true } }),
    client.tbl_clinic_closures.findMany({ where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS, ccl_date: dateOnlyToDate(date) }, select: { ccl_open: true, ccl_close: true, ccl_reason: true } }),
    client.tbl_vet_absences.findMany({
      where: { cli_id: ctx.cliId, use_id_vet: vetId, sta_id: ACTIVE_STATUS, vab_start: { lt: dayEnd }, vab_end: { gt: dayStart } },
      select: { vab_start: true, vab_end: true },
    }),
  ]);
  const bounds = { dayStart, dayEnd, timezone };
  return {
    weekday,
    holiday,
    clinicRanges: rangesForDay(toHours(clinicRows, "chr"), dayKey),
    vetRanges: vetRows.length ? rangesForDay(toHours(vetRows, "vhr"), dayKey) : null,
    closures: closureRows.map((row) =>
      row.ccl_open
        ? { start: toMinutes(columnToTime(row.ccl_open)), end: toMinutes(columnToTime(row.ccl_close)), reason: row.ccl_reason, fullDay: false }
        : { start: 0, end: DAY_MINUTES, reason: row.ccl_reason, fullDay: true }
    ),
    absences: absenceRows.map((row) => {
      const end = new Date(row.vab_end);
      const local = zonedParts(end, timezone);
      return { start: minuteInDay(new Date(row.vab_start), bounds), end: minuteInDay(end, bounds), untilLabel: `${dateLabel(local.date)} a las ${timeLabel(local.minutes)}` };
    }),
  };
};

/** Minutos locales de inicio y fin de una cita del mismo día (rangeProblem ya lo verificó). */
const slotMinutes = (start, end, timezone) => {
  const from = zonedParts(start, timezone);
  const to = zonedParts(end, timezone);
  return { date: from.date, startMin: from.minutes, endMin: to.date === from.date ? to.minutes : DAY_MINUTES };
};

/**
 * La cita cabe en el horario de la clínica y del veterinario (DOM-29); si no, 409 con el motivo. Con
 * `outsideHours` (urgencia, permiso que verifica la ruta) se acepta sin revisar. Quien llama bloqueó al
 * veterinario (USUARIO), el mismo bloqueo que toman las ausencias y el horario del veterinario.
 */
export const assertWithinSchedule = async (tx, { vetId, start, end, outsideHours = false }, ctx) => {
  if (outsideHours) return;
  const timezone = await clinicTimezone(tx, ctx);
  const { date, startMin, endMin } = slotMinutes(start, end, timezone);
  const day = await loadDay(tx, { vetId, date, timezone }, ctx);
  const vet = await tx.tbl_users.findUnique({ where: { use_id: vetId }, select: USER_NAME_SELECT.select });
  const problem = scheduleProblem({ date, startMin, endMin, day, vetName: userFullName(vet) ?? "El veterinario" });
  if (problem) throw httpError(409, problem);
};

/** Horario inicial de una clínica nueva (decisión 7), dentro de la transacción que la crea. */
export const insertDefaultClinicHours = (tx, cliId, useId) =>
  tx.tbl_clinic_hours.createMany({
    data: DEFAULT_CLINIC_HOURS.map((range) => ({
      chr_id: newId(),
      cli_id: cliId,
      chr_weekday: range.weekday,
      chr_open: timeToColumn(range.open),
      chr_close: timeToColumn(range.close),
      chr_create_by: useId,
    })),
  });

const sortHours = (hours) => [...hours].sort((a, b) => a.weekday - b.weekday || toMinutes(a.open) - toMinutes(b.open));

/** Horario semanal de la clínica, si ya lo revisó, y su zona horaria. */
export const getClinicHours = async (ctx) => {
  const [rows, clinic] = await Promise.all([
    prisma.tbl_clinic_hours.findMany({ where: { cli_id: ctx.cliId }, select: { chr_weekday: true, chr_open: true, chr_close: true } }),
    prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_hours_reviewed_at: true, cli_timezone: true } }),
  ]);
  return { hours: sortHours(toHours(rows, "chr")), reviewedAt: clinic?.cli_hours_reviewed_at ?? null, timezone: clinic?.cli_timezone ?? "UTC" };
};

/** Reemplaza el horario semanal de la clínica (bloqueo CLINICA); al menos un tramo de lunes a domingo. */
export const saveClinicHours = ({ hours, ctx }) => {
  const problem = hoursProblem(hours);
  if (problem) throw httpError(400, problem);
  if (!hours.some((range) => Number(range.weekday) !== HOLIDAY_WEEKDAY)) throw httpError(400, "La clínica necesita al menos un tramo de atención en la semana.");
  const clean = sortHours(hours.map((range) => ({ weekday: Number(range.weekday), open: range.open, close: range.close })));
  return withLockedTransaction(
    { CLINICA: ctx.cliId },
    async (tx) => {
      const before = await tx.tbl_clinic_hours.findMany({ where: { cli_id: ctx.cliId }, select: { chr_weekday: true, chr_open: true, chr_close: true } });
      await tx.tbl_clinic_hours.deleteMany({ where: { cli_id: ctx.cliId } });
      await tx.tbl_clinic_hours.createMany({
        data: clean.map((range) => ({ chr_id: newId(), cli_id: ctx.cliId, chr_weekday: range.weekday, chr_open: timeToColumn(range.open), chr_close: timeToColumn(range.close), chr_create_by: ctx.useId })),
      });
      await tx.tbl_clinics.update({ where: { cli_id: ctx.cliId }, data: { cli_hours_reviewed_at: new Date(), cli_update_by: ctx.useId } });
      const oldValue = hoursSummary(toHours(before, "chr"));
      const newValue = hoursSummary(clean);
      await writeAudit(tx, {
        entity: AUDIT_ENTITIES.CLINIC_HOURS,
        recordId: ctx.cliId,
        operation: AUDIT_OPERATIONS.UPDATE,
        ctx,
        changes: oldValue === newValue ? [{ field: "horario_revisado", oldValue: null, newValue: "sí" }] : [{ field: "horario", oldValue, newValue }],
      });
      return { message: "Horario de la clínica guardado." };
    },
    { idempotent: true }
  );
};

const CLOSURE_SELECT = Object.freeze({ ccl_id: true, ccl_date: true, ccl_open: true, ccl_close: true, ccl_reason: true });
const closureDto = (row) => ({ cclId: row.ccl_id, date: toDateOnly(row.ccl_date), open: columnToTime(row.ccl_open), close: columnToTime(row.ccl_close), reason: row.ccl_reason });

/** Cierres de la clínica desde una fecha (hoy por defecto), en orden. */
export const listClosures = async ({ from }, ctx) => {
  const since = from || (await clinicToday(ctx.cliId));
  const rows = await prisma.tbl_clinic_closures.findMany({
    where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS, ccl_date: { gte: dateOnlyToDate(since) } },
    select: CLOSURE_SELECT,
    orderBy: [{ ccl_date: "asc" }, { ccl_open: "asc" }],
    take: 200,
  });
  return rows.map(closureDto);
};

const CLOSURE_IDEMPOTENCY = Object.freeze({
  model: "tbl_clinic_closures",
  keyField: "ccl_idempotency_key",
  hashField: "ccl_idempotency_hash",
  ownerField: "ccl_create_by",
  replay: (row) => ({ message: "Cierre registrado.", cclId: row.ccl_id }),
});

/** Cierre puntual: día completo (sin horas) o un tramo; desde hoy. */
export const createClosure = ({ date, open, close, reason, ctx, idempotencyKey }) => {
  if (Boolean(open) !== Boolean(close)) throw httpError(400, "Escribe la hora de inicio y la de fin del cierre, o ninguna para el día completo.");
  if (open && toMinutes(open) >= toMinutes(close)) throw httpError(400, "La hora de inicio del cierre debe ser antes de la de fin.");
  const content = { date, open: open || null, close: close || null, reason: trimmed(reason) };
  return runIdempotent({
    target: CLOSURE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: content,
    execute: (idempotencyData) =>
      withTransaction(async (tx) => {
        if (date < (await clinicToday(ctx.cliId, tx))) throw httpError(400, "El cierre no puede ser en una fecha pasada.");
        const cclId = newId();
        await tx.tbl_clinic_closures.create({
          data: {
            ccl_id: cclId,
            cli_id: ctx.cliId,
            ccl_date: dateOnlyToDate(date),
            ccl_open: content.open ? timeToColumn(content.open) : null,
            ccl_close: content.close ? timeToColumn(content.close) : null,
            ccl_reason: content.reason,
            sta_id: ACTIVE_STATUS,
            ...idempotencyData,
            ccl_create_by: ctx.useId,
            ccl_update_by: ctx.useId,
          },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.CLINIC_CLOSURE,
          recordId: cclId,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: [
            { field: "ccl_date", oldValue: null, newValue: date },
            { field: "tramo", oldValue: null, newValue: content.open ? `${content.open}-${content.close}` : "día completo" },
            { field: "ccl_reason", oldValue: null, newValue: content.reason },
          ],
        });
        return { message: "Cierre registrado.", cclId };
      }),
  });
};

/** Quita un cierre (borrado lógico, con bitácora). */
export const deleteClosure = ({ cclId, ctx }) =>
  withTransaction(
    async (tx) => {
      const { count } = await tx.tbl_clinic_closures.updateMany({
        where: { ccl_id: cclId, cli_id: ctx.cliId, sta_id: ACTIVE_STATUS },
        data: { sta_id: DELETED_STATUS, ccl_delete_by: ctx.useId, ccl_delete_at: new Date(), ccl_update_by: ctx.useId },
      });
      if (count === 0) throw notFound("No se encontró el cierre.");
      await writeAudit(tx, { entity: AUDIT_ENTITIES.CLINIC_CLOSURE, recordId: cclId, operation: AUDIT_OPERATIONS.DELETE, ctx, changes: [{ field: "sta_id", oldValue: String(ACTIVE_STATUS), newValue: String(DELETED_STATUS) }] });
      return { message: "Cierre eliminado." };
    },
    { idempotent: true }
  );

const ABSENCE_SELECT = Object.freeze({ vab_id: true, use_id_vet: true, vab_start: true, vab_end: true, vab_reason: true });
const absenceDto = (row) => ({ vabId: row.vab_id, vetId: row.use_id_vet, start: row.vab_start, end: row.vab_end, reason: row.vab_reason });

/** Horario propio del veterinario (vacío = el de la clínica) y sus ausencias que no han terminado. */
export const getVetSchedule = async ({ vetId }, ctx) => {
  const vetName = await loadVet(prisma, vetId, ctx);
  const [rows, absences] = await Promise.all([
    prisma.tbl_vet_hours.findMany({ where: { cli_id: ctx.cliId, use_id_vet: vetId }, select: { vhr_weekday: true, vhr_open: true, vhr_close: true } }),
    prisma.tbl_vet_absences.findMany({
      where: { cli_id: ctx.cliId, use_id_vet: vetId, sta_id: ACTIVE_STATUS, vab_end: { gt: new Date() } },
      select: ABSENCE_SELECT,
      orderBy: { vab_start: "asc" },
      take: 100,
    }),
  ]);
  const hours = sortHours(toHours(rows, "vhr"));
  return { vetId, vetName, usesClinicHours: hours.length === 0, hours, absences: absences.map(absenceDto) };
};

/** Reemplaza el horario propio del veterinario (bloqueo USUARIO); vacío vuelve al de la clínica. */
export const saveVetHours = ({ vetId, hours, ctx, canEditAnyVet }) => {
  assertCanEditVet(vetId, ctx, canEditAnyVet);
  const problem = hoursProblem(hours);
  if (problem) throw httpError(400, problem);
  const clean = sortHours(hours.map((range) => ({ weekday: Number(range.weekday), open: range.open, close: range.close })));
  return withLockedTransaction(
    { USUARIO: vetId },
    async (tx) => {
      await loadVet(tx, vetId, ctx);
      const before = await tx.tbl_vet_hours.findMany({ where: { cli_id: ctx.cliId, use_id_vet: vetId }, select: { vhr_weekday: true, vhr_open: true, vhr_close: true } });
      await tx.tbl_vet_hours.deleteMany({ where: { cli_id: ctx.cliId, use_id_vet: vetId } });
      if (clean.length) {
        await tx.tbl_vet_hours.createMany({
          data: clean.map((range) => ({
            vhr_id: newId(),
            cli_id: ctx.cliId,
            use_id_vet: vetId,
            vhr_weekday: range.weekday,
            vhr_open: timeToColumn(range.open),
            vhr_close: timeToColumn(range.close),
            vhr_create_by: ctx.useId,
          })),
        });
      }
      const oldValue = hoursSummary(toHours(before, "vhr")) ?? "horario de la clínica";
      const newValue = hoursSummary(clean) ?? "horario de la clínica";
      if (oldValue !== newValue) {
        await writeAudit(tx, { entity: AUDIT_ENTITIES.VET_HOURS, recordId: vetId, operation: AUDIT_OPERATIONS.UPDATE, ctx, changes: [{ field: "horario", oldValue, newValue }] });
      }
      return { message: clean.length ? "Horario del veterinario guardado." : "El veterinario atiende en el horario de la clínica." };
    },
    { idempotent: true }
  );
};

const ABSENCE_IDEMPOTENCY = Object.freeze({
  model: "tbl_vet_absences",
  keyField: "vab_idempotency_key",
  hashField: "vab_idempotency_hash",
  ownerField: "vab_create_by",
  replay: (row) => ({ message: "Ausencia registrada.", vabId: row.vab_id }),
});

/** Ausencia de un veterinario (bloqueo USUARIO, el mismo de agendar): termina en el futuro, hasta 365 días. */
export const createAbsence = ({ vetId, start, end, reason, ctx, idempotencyKey, canEditAnyVet }) => {
  assertCanEditVet(vetId, ctx, canEditAnyVet);
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (Number.isNaN(startDate.getTime()) || startDate >= endDate) throw httpError(400, "La ausencia debe terminar después de empezar.");
  if (endDate.getTime() - startDate.getTime() > MAX_ABSENCE_DAYS * DAY_MS) throw httpError(400, `Una ausencia dura como máximo ${MAX_ABSENCE_DAYS} días.`);
  if (endDate <= new Date()) throw httpError(400, "La ausencia ya terminó: no hace falta registrarla.");
  const content = { vetId, start: startDate.toISOString(), end: endDate.toISOString(), reason: trimmed(reason) };
  return runIdempotent({
    target: ABSENCE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: content,
    execute: (idempotencyData) =>
      withLockedTransaction({ USUARIO: vetId }, async (tx) => {
        await loadVet(tx, vetId, ctx);
        const vabId = newId();
        await tx.tbl_vet_absences.create({
          data: {
            vab_id: vabId,
            cli_id: ctx.cliId,
            use_id_vet: vetId,
            vab_start: startDate,
            vab_end: endDate,
            vab_reason: content.reason,
            sta_id: ACTIVE_STATUS,
            ...idempotencyData,
            vab_create_by: ctx.useId,
            vab_update_by: ctx.useId,
          },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.VET_ABSENCE,
          recordId: vabId,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: [
            { field: "use_id_vet", oldValue: null, newValue: vetId },
            { field: "vab_start", oldValue: null, newValue: content.start },
            { field: "vab_end", oldValue: null, newValue: content.end },
            { field: "vab_reason", oldValue: null, newValue: content.reason },
          ],
        });
        return { message: "Ausencia registrada.", vabId };
      }),
  });
};

/** Quita una ausencia (borrado lógico) bajo el bloqueo del veterinario. */
export const deleteAbsence = async ({ vabId, ctx, canEditAnyVet }) => {
  const peek = await prisma.tbl_vet_absences.findFirst({ where: { vab_id: vabId, cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { use_id_vet: true } });
  if (!peek) throw notFound("No se encontró la ausencia.");
  assertCanEditVet(peek.use_id_vet, ctx, canEditAnyVet);
  return withLockedTransaction(
    { USUARIO: peek.use_id_vet },
    async (tx) => {
      const { count } = await tx.tbl_vet_absences.updateMany({
        where: { vab_id: vabId, cli_id: ctx.cliId, sta_id: ACTIVE_STATUS },
        data: { sta_id: DELETED_STATUS, vab_delete_by: ctx.useId, vab_delete_at: new Date(), vab_update_by: ctx.useId },
      });
      if (count === 0) throw notFound("No se encontró la ausencia.");
      await writeAudit(tx, { entity: AUDIT_ENTITIES.VET_ABSENCE, recordId: vabId, operation: AUDIT_OPERATIONS.DELETE, ctx, changes: [{ field: "sta_id", oldValue: String(ACTIVE_STATUS), newValue: String(DELETED_STATUS) }] });
      return { message: "Ausencia eliminada." };
    },
    { idempotent: true }
  );
};

/**
 * Horas libres de un veterinario un día para una cita de `minutes`: lo abierto (clínica, veterinario,
 * festivos, cierres, ausencias) sin sus citas activas, en pasos de 15 minutos, desde ahora si es hoy.
 */
export const listFreeSlots = async ({ vetId, date, minutes }, ctx) => {
  await loadVet(prisma, vetId, ctx);
  const timezone = await clinicTimezone(prisma, ctx);
  const today = await clinicToday(ctx.cliId);
  if (date < today) return [];
  const day = await loadDay(prisma, { vetId, date, timezone }, ctx);
  const dayStart = zonedToUtc(date, 0, timezone);
  const dayEnd = zonedToUtc(addDaysToDateOnly(date, 1), 0, timezone);
  const appointments = await prisma.tbl_appointments.findMany({
    // Las llegadas sin cita no ocupan un hueco (ADR-0022, decisión 3).
    where: { cli_id: ctx.cliId, use_id_vet: vetId, apt_state: { in: ACTIVE_STATES }, apt_walk_in: false, apt_start: { lt: dayEnd }, apt_end: { gt: dayStart } },
    select: { apt_start: true, apt_end: true },
  });
  const bounds = { dayStart, dayEnd, timezone };
  const busy = appointments.map((row) => ({ start: minuteInDay(new Date(row.apt_start), bounds), end: minuteInDay(new Date(row.apt_end), bounds) }));
  const fromMin = date === today ? zonedParts(new Date(), timezone).minutes : 0;
  return freeSlots({ open: openRanges(day), busy, minutes: Number(minutes), fromMin }).map((start) => ({
    start: zonedToUtc(date, start, timezone).toISOString(),
    end: zonedToUtc(date, start + Number(minutes), timezone).toISOString(),
    label: minutesToTime(start),
  }));
};

/**
 * Citas activas futuras sin la marca "fuera de horario" que ya no caben en el horario (decisión 8): se
 * listan para reprogramarlas a mano; no se tocan.
 */
export const listOutOfSchedule = async (ctx) => {
  const timezone = await clinicTimezone(prisma, ctx);
  const now = new Date();
  const rows = await prisma.tbl_appointments.findMany({
    where: { cli_id: ctx.cliId, apt_state: { in: ACTIVE_STATES }, apt_outside_hours: false, apt_walk_in: false, apt_start: { gte: now, lt: new Date(now.getTime() + OUT_OF_SCHEDULE_DAYS * DAY_MS) } },
    select: { apt_id: true, apt_start: true, apt_end: true, use_id_vet: true, vet_user: USER_NAME_SELECT, tbl_pets: { select: { pet_name: true } } },
    orderBy: { apt_start: "asc" },
    take: 1000,
  });
  const days = new Map();
  const result = [];
  for (const row of rows) {
    const { date, startMin, endMin } = slotMinutes(new Date(row.apt_start), new Date(row.apt_end), timezone);
    const key = `${row.use_id_vet}|${date}`;
    if (!days.has(key)) days.set(key, await loadDay(prisma, { vetId: row.use_id_vet, date, timezone }, ctx));
    const vetName = userFullName(row.vet_user) ?? "El veterinario";
    const problem = scheduleProblem({ date, startMin, endMin, day: days.get(key), vetName });
    if (problem) result.push({ aptId: row.apt_id, start: row.apt_start, end: row.apt_end, vetName, petName: row.tbl_pets?.pet_name ?? null, problem });
    if (result.length >= OUT_OF_SCHEDULE_LIMIT) break;
  }
  return result;
};

/** Festivos de Colombia de un año (por defecto el de hoy en la clínica). */
export const getHolidays = async ({ year }, ctx) => {
  const value = year ? Number(year) : Number((await clinicToday(ctx.cliId)).slice(0, 4));
  return colombianHolidays(value);
};
