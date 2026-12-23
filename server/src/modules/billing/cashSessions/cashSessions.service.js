// Turnos de caja (ADR-0017, decisión 7): cada persona que cobra abre su turno con una base, registra
// ingresos y egresos de efectivo con motivo y lo cierra con arqueo. El efectivo esperado se calcula
// desde los pagos, el cambio, los movimientos y los reembolsos (ADR-0004, decisión 6); al cerrar se
// guardan el contado, el esperado y la diferencia como acta, y el turno ya no cambia.
import { prisma } from "../../../common/configs/prismaClient.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { AUDIT_ENTITIES, AUDIT_OPERATIONS, writeAudit } from "../../../common/services/audit.service.js";
import { dateRangeFilter, filtersWhere, idFilter, paginate } from "../../../common/utils/pagination.utils.js";
import { USER_NAME_SELECT, userFullName } from "../../../common/utils/user.utils.js";
import { httpError, notFound } from "../../../common/utils/httpError.utils.js";
import { newId } from "../../../common/utils/id.utils.js";
import { moneyGt, moneyText, optionalMoneyText, toMoney } from "../../../common/utils/money.utils.js";
import { renderCashClosePdf } from "../../../common/services/pdf.service.js";
import { CASH_MOVEMENT_TYPES, expectedCash, PAYMENT_METHODS, totalsByMethod } from "./cashSessionsTerms.js";

const NOT_FOUND = "No se encontró el turno de caja.";
const NOT_OPEN = "El turno de caja ya está cerrado.";

const SESSION_SELECT = Object.freeze({
  csh_id: true,
  cli_id: true,
  use_id: true,
  csh_state: true,
  csh_opening_amount: true,
  csh_opened_at: true,
  csh_closed_at: true,
  csh_counted_amount: true,
  csh_expected_amount: true,
  csh_difference: true,
  csh_close_reason: true,
  cashier: USER_NAME_SELECT,
  closed_by_user: USER_NAME_SELECT,
});

/** Lo que entró y salió del turno, y el efectivo esperado (Decimal). */
export const sessionSummary = async (db, session, ctx) => {
  const cshId = session.csh_id;
  const [payments, sales, movements, refunds] = await Promise.all([
    db.tbl_sale_payments.findMany({ where: { csh_id: cshId }, select: { spy_method: true, spy_amount: true } }),
    db.tbl_sales.findMany({ where: { cli_id: ctx.cliId, csh_id: cshId, sal_state: "PAID" }, select: { sal_total: true, sal_change: true } }),
    db.tbl_cash_movements.findMany({
      where: { csh_id: cshId },
      select: { cmv_id: true, cmv_type: true, cmv_amount: true, cmv_reason: true, cmv_create_at: true, tbl_users: USER_NAME_SELECT },
      orderBy: [{ cmv_create_at: "asc" }, { cmv_id: "asc" }],
    }),
    db.tbl_credit_notes.findMany({ where: { cli_id: ctx.cliId, csh_id: cshId }, select: { cnt_total: true } }),
  ]);
  const byMethod = totalsByMethod(payments.map((p) => ({ method: p.spy_method, amount: p.spy_amount })));
  const ins = movements.filter((m) => m.cmv_type === CASH_MOVEMENT_TYPES.IN).map((m) => m.cmv_amount);
  const outs = movements.filter((m) => m.cmv_type === CASH_MOVEMENT_TYPES.OUT).map((m) => m.cmv_amount);
  const expected = expectedCash({
    opening: session.csh_opening_amount,
    cashPayments: payments.filter((p) => p.spy_method === "CASH").map((p) => p.spy_amount),
    changes: sales.map((s) => s.sal_change),
    ins,
    outs,
    cashRefunds: refunds.map((r) => r.cnt_total),
  });
  const sum = (values) => values.reduce((acc, value) => acc.plus(toMoney(value)), toMoney(0));
  return {
    expected,
    salesCount: sales.length,
    salesTotal: sum(sales.map((s) => s.sal_total)),
    changeTotal: sum(sales.map((s) => s.sal_change)),
    refundsTotal: sum(refunds.map((r) => r.cnt_total)),
    insTotal: sum(ins),
    outsTotal: sum(outs),
    byMethod,
    movements,
  };
};

const sessionDto = (row, summary) => ({
  cshId: row.csh_id,
  state: row.csh_state,
  cashierId: row.use_id,
  cashierName: userFullName(row.cashier),
  openingAmount: moneyText(row.csh_opening_amount),
  openedAt: row.csh_opened_at,
  closedAt: row.csh_closed_at,
  closedByName: userFullName(row.closed_by_user),
  countedAmount: optionalMoneyText(row.csh_counted_amount),
  expectedAmount: optionalMoneyText(row.csh_expected_amount),
  difference: optionalMoneyText(row.csh_difference),
  closeReason: row.csh_close_reason,
  ...(summary
    ? {
        expectedCash: moneyText(summary.expected),
        salesCount: summary.salesCount,
        salesTotal: moneyText(summary.salesTotal),
        changeTotal: moneyText(summary.changeTotal),
        refundsTotal: moneyText(summary.refundsTotal),
        insTotal: moneyText(summary.insTotal),
        outsTotal: moneyText(summary.outsTotal),
        byMethod: Object.entries(summary.byMethod).map(([method, amount]) => ({ method, label: PAYMENT_METHODS[method], amount: moneyText(amount) })),
        movements: summary.movements.map((m) => ({
          cmvId: m.cmv_id,
          type: m.cmv_type,
          amount: moneyText(m.cmv_amount),
          reason: m.cmv_reason,
          createdAt: m.cmv_create_at,
          createdByName: userFullName(m.tbl_users),
        })),
      }
    : {}),
});

/** Turno abierto de un usuario (sin bloquear), o null. */
export const findOpenSession = (db, useId, ctx) => db.tbl_cash_sessions.findFirst({ where: { cli_id: ctx.cliId, use_id: useId, csh_state: "OPEN" } });

/**
 * Turno abierto de quien cobra, para cobrar o reembolsar: 409 si no tiene. Se usa antes de bloquear
 * (para saber qué TURNO_CAJA bloquear) y se revalida bajo el bloqueo con assertSessionStillOpen.
 */
export const requireOpenSession = async (ctx) => {
  const session = await findOpenSession(prisma, ctx.useId, ctx);
  if (!session) throw httpError(409, "Abre tu turno de caja antes de cobrar.");
  return session;
};

/** Bajo el bloqueo del turno: sigue abierto y es de quien cobra. */
export const assertSessionStillOpen = async (tx, cshId, ctx) => {
  const session = await tx.tbl_cash_sessions.findFirst({ where: { csh_id: cshId, cli_id: ctx.cliId } });
  if (!session || session.csh_state !== "OPEN" || session.use_id !== ctx.useId) throw httpError(409, "Tu turno de caja se cerró. Abre uno nuevo para cobrar.");
  return session;
};

// ---------------------------------------------------------------------------------------------
// Consultas.
// ---------------------------------------------------------------------------------------------

/** El turno abierto de quien consulta, con su resumen; null si no tiene. */
export const getMySession = async (ctx) => {
  const open = await findOpenSession(prisma, ctx.useId, ctx);
  if (!open) return { session: null };
  const row = await prisma.tbl_cash_sessions.findFirst({ where: { csh_id: open.csh_id, cli_id: ctx.cliId }, select: SESSION_SELECT });
  return { session: sessionDto(row, await sessionSummary(prisma, row, ctx)) };
};

/** Un turno con su resumen. Sin `canManage`, solo los propios. */
export const getSession = async ({ cshId, canManage }, ctx) => {
  const row = await prisma.tbl_cash_sessions.findFirst({
    where: { csh_id: cshId, cli_id: ctx.cliId, ...(canManage ? {} : { use_id: ctx.useId }) },
    select: SESSION_SELECT,
  });
  if (!row) throw notFound(NOT_FOUND);
  return sessionDto(row, await sessionSummary(prisma, row, ctx));
};

/** Listado de turnos, lo más reciente primero. Sin `canManage`, solo los propios. */
export const paginationSessions = async ({ state, useId, from, to, first, rows, page, limit, canManage }, ctx) => {
  const where = filtersWhere({ cli_id: ctx.cliId, ...(canManage ? {} : { use_id: ctx.useId }) }, [
    state ? { csh_state: state } : null,
    canManage ? idFilter("use_id", useId) : null,
    dateRangeFilter("csh_opened_at", from, to),
  ]);
  const result = await paginate(prisma.tbl_cash_sessions, { where, select: SESSION_SELECT, orderBy: [{ csh_opened_at: "desc" }, { csh_id: "desc" }] }, { first, rows, page, limit });
  return { ...result, results: result.results.map((row) => sessionDto(row)) };
};

/** PDF del cierre (o del turno abierto, como corte parcial). */
export const getSessionPdf = async ({ cshId, canManage }, ctx) => {
  const session = await getSession({ cshId, canManage }, ctx);
  const clinic = await prisma.tbl_clinics.findUnique({ where: { cli_id: ctx.cliId }, select: { cli_name: true, cli_tax_id: true, cli_timezone: true } });
  const buffer = await renderCashClosePdf({ clinic: { name: clinic.cli_name, taxId: clinic.cli_tax_id }, timezone: clinic.cli_timezone, session });
  return { buffer, fileName: `turno-caja-${session.openedAt.toISOString().slice(0, 10)}.pdf` };
};

// ---------------------------------------------------------------------------------------------
// Escrituras.
// ---------------------------------------------------------------------------------------------

const OPEN_IDEMPOTENCY = Object.freeze({
  model: "tbl_cash_sessions",
  keyField: "csh_idempotency_key",
  hashField: "csh_idempotency_hash",
  ownerField: "csh_create_by",
  replay: (row) => ({ message: "Turno de caja abierto.", cshId: row.csh_id }),
});

/** Abre el turno de quien lo pide. Uno abierto por usuario (uq_cash_sessions_open_user). */
export const openSession = ({ openingAmount, ctx, idempotencyKey }) =>
  runIdempotent({
    target: OPEN_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { openingAmount },
    execute: (idempotencyData) =>
      withLockedTransaction({ USUARIO: ctx.useId }, async (tx) => {
        if (await findOpenSession(tx, ctx.useId, ctx)) throw httpError(409, "Ya tienes un turno de caja abierto.");
        const cshId = newId();
        await tx.tbl_cash_sessions.create({
          data: { csh_id: cshId, cli_id: ctx.cliId, use_id: ctx.useId, csh_opening_amount: moneyText(openingAmount), csh_create_by: ctx.useId, csh_update_by: ctx.useId, ...idempotencyData },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.CASH_SESSION,
          recordId: cshId,
          operation: AUDIT_OPERATIONS.CREATE,
          ctx,
          changes: [{ field: "base", oldValue: null, newValue: moneyText(openingAmount) }],
        });
        return { message: "Turno de caja abierto.", cshId };
      }),
  });

const MOVEMENT_IDEMPOTENCY = Object.freeze({
  model: "tbl_cash_movements",
  keyField: "cmv_idempotency_key",
  hashField: "cmv_idempotency_hash",
  ownerField: "cmv_create_by",
  replay: () => ({ message: "Movimiento de caja registrado." }),
});

/** Ingreso o egreso de efectivo en el propio turno abierto. Un egreso no supera el efectivo esperado. */
export const addMovement = ({ cshId, type, amount, reason, ctx, idempotencyKey }) =>
  runIdempotent({
    target: MOVEMENT_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { cshId, type, amount, reason },
    execute: (idempotencyData) =>
      withLockedTransaction({ TURNO_CAJA: cshId }, async (tx) => {
        const session = await tx.tbl_cash_sessions.findFirst({ where: { csh_id: cshId, cli_id: ctx.cliId } });
        if (!session || session.use_id !== ctx.useId) throw notFound(NOT_FOUND);
        if (session.csh_state !== "OPEN") throw httpError(409, NOT_OPEN);
        if (type === CASH_MOVEMENT_TYPES.OUT) {
          const { expected } = await sessionSummary(tx, session, ctx);
          if (moneyGt(amount, expected)) throw httpError(409, `El egreso supera el efectivo del turno (${moneyText(expected)}).`);
        }
        await tx.tbl_cash_movements.create({
          data: { cmv_id: newId(), csh_id: cshId, cmv_type: type, cmv_amount: moneyText(amount), cmv_reason: reason, cmv_create_by: ctx.useId, ...idempotencyData },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.CASH_SESSION,
          recordId: cshId,
          operation: AUDIT_OPERATIONS.UPDATE,
          ctx,
          changes: [
            { field: type === CASH_MOVEMENT_TYPES.IN ? "ingreso" : "egreso", oldValue: null, newValue: moneyText(amount) },
            { field: "motivo", oldValue: null, newValue: reason },
          ],
        });
        return { message: "Movimiento de caja registrado." };
      }),
  });

const CLOSE_IDEMPOTENCY = Object.freeze({
  model: "tbl_cash_sessions",
  keyField: "csh_close_idempotency_key",
  hashField: "csh_close_idempotency_hash",
  ownerField: "csh_closed_by",
  replay: (row) => ({ message: "Turno de caja cerrado.", difference: optionalMoneyText(row.csh_difference) }),
});

/**
 * Cierra un turno con arqueo: guarda el contado, el esperado y la diferencia. El propio turno, o el de
 * otra persona con `billing.cash.manage` y motivo (`asManager`).
 */
export const closeSession = ({ cshId, countedAmount, reason, asManager, ctx, idempotencyKey }) =>
  runIdempotent({
    target: CLOSE_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { cshId, countedAmount, reason: reason ?? null },
    execute: (idempotencyData) =>
      withLockedTransaction({ TURNO_CAJA: cshId }, async (tx) => {
        const session = await tx.tbl_cash_sessions.findFirst({ where: { csh_id: cshId, cli_id: ctx.cliId } });
        if (!session) throw notFound(NOT_FOUND);
        const own = session.use_id === ctx.useId;
        if (!own && !asManager) throw notFound(NOT_FOUND);
        if (!own && !reason) throw httpError(400, "Escribe el motivo para cerrar el turno de otra persona.");
        if (session.csh_state !== "OPEN") throw httpError(409, NOT_OPEN);
        const { expected } = await sessionSummary(tx, session, ctx);
        const difference = toMoney(countedAmount).minus(expected);
        await tx.tbl_cash_sessions.update({
          where: { csh_id: cshId },
          data: {
            csh_state: "CLOSED",
            csh_closed_at: new Date(),
            csh_closed_by: ctx.useId,
            csh_counted_amount: moneyText(countedAmount),
            csh_expected_amount: moneyText(expected),
            csh_difference: difference.toFixed(2),
            csh_close_reason: own ? (reason ?? null) : reason,
            csh_update_by: ctx.useId,
            ...idempotencyData,
          },
        });
        await writeAudit(tx, {
          entity: AUDIT_ENTITIES.CASH_SESSION,
          recordId: cshId,
          operation: AUDIT_OPERATIONS.CLOSE,
          ctx,
          changes: [
            { field: "contado", oldValue: null, newValue: moneyText(countedAmount) },
            { field: "esperado", oldValue: null, newValue: moneyText(expected) },
            { field: "diferencia", oldValue: null, newValue: difference.toFixed(2) },
            ...(reason ? [{ field: "motivo", oldValue: null, newValue: reason }] : []),
          ],
        });
        return { message: "Turno de caja cerrado.", difference: difference.toFixed(2) };
      }),
  });
