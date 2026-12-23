// Reglas puras del turno de caja (ADR-0017, decisión 7), sin BD. Importes como Decimal (DEC-024).
import { sumMoney, toMoney } from "../../../common/utils/money.utils.js";

/** Medios de pago (ck_sale_payments_method) y su nombre en pantalla y en el PDF. */
export const PAYMENT_METHODS = Object.freeze({
  CASH: "Efectivo",
  DEBIT_CARD: "Tarjeta débito",
  CREDIT_CARD: "Tarjeta crédito",
  TRANSFER: "Transferencia",
  OTHER: "Otro",
});
export const PAYMENT_METHOD_CODES = Object.freeze(Object.keys(PAYMENT_METHODS));

/** Ingreso o egreso manual de efectivo (ck_cash_movements_type). */
export const CASH_MOVEMENT_TYPES = Object.freeze({ IN: "IN", OUT: "OUT" });

/**
 * Efectivo esperado del turno: base + efectivo cobrado − cambio entregado + ingresos − egresos −
 * reembolsos en efectivo. Todo como listas de importes (texto o Decimal de la BD).
 */
export const expectedCash = ({ opening, cashPayments = [], changes = [], ins = [], outs = [], cashRefunds = [] }) =>
  toMoney(opening).plus(sumMoney(cashPayments)).minus(sumMoney(changes)).plus(sumMoney(ins)).minus(sumMoney(outs)).minus(sumMoney(cashRefunds));

/** Totales por medio de pago: { CASH: Decimal, ... } con todos los medios. */
export const totalsByMethod = (payments) => {
  const totals = Object.fromEntries(PAYMENT_METHOD_CODES.map((code) => [code, toMoney(0)]));
  for (const payment of payments) totals[payment.method] = totals[payment.method].plus(toMoney(payment.amount));
  return totals;
};
