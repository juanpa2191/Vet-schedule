// Reglas puras de las ventas y las notas crédito (ADR-0017, decisiones 3 a 6 y 13), sin BD. Importes
// como Decimal con money.utils.js (DEC-024): una sola regla de redondeo, por línea antes de sumar.
import {
  moneyGt,
  moneyLt,
  multiplyMoney,
  proportionalMoney,
  roundMoney,
  splitGross,
  sumMoney,
  toMoney,
  vatRateOf,
} from "../../../common/utils/money.utils.js";

export const SALE_STATES = Object.freeze({ OPEN: "OPEN", PAID: "PAID", DISCARDED: "DISCARDED" });
export const BUYER_TYPES = Object.freeze({ FINAL_CONSUMER: "FINAL_CONSUMER", OWNER: "OWNER" });
export const LINE_KINDS = Object.freeze({ SERVICE: "SERVICE", PRODUCT: "PRODUCT" });

/** Conceptos de la nota crédito (ck_credit_notes_concept), con los de la DIAN como referencia. */
export const CREDIT_CONCEPTS = Object.freeze({
  RETURN: "RETURN",
  CANCELLATION: "CANCELLATION",
  DISCOUNT: "DISCOUNT",
  PRICE_ADJUSTMENT: "PRICE_ADJUSTMENT",
});
/** Los que devuelven unidades (y pueden volver al inventario); los demás solo devuelven dinero. */
export const QUANTITY_CONCEPTS = Object.freeze([CREDIT_CONCEPTS.RETURN, CREDIT_CONCEPTS.CANCELLATION]);

export const MAX_LINES = 50;

/** Atenciones que se cobran y cuántos días atrás se sugieren (decisión 6). */
export const CHARGEABLE_RECORD_TYPES = Object.freeze(["CONSULTATION", "VACCINATION", "DEWORMING"]);
export const SUGGESTION_DAYS = 30;

/**
 * Importes de una línea (decisión 3): bruto = cantidad × precio − descuento; si la clínica es
 * responsable de IVA, la base y el IVA salen del bruto con la tarifa del tratamiento. Devuelve
 * { rate, base, vat, total } como Decimal, o { error } si el descuento supera el valor.
 */
export const lineAmounts = ({ quantity, unitPrice, discount, vat, vatResponsible }) => {
  const gross = multiplyMoney(quantity, unitPrice);
  const discountValue = roundMoney(discount ?? 0);
  if (moneyGt(discountValue, gross)) return { error: "El descuento no puede superar el valor de la línea." };
  const rate = vatRateOf(vat, vatResponsible);
  const { base, vat: vatAmount, total } = splitGross(gross.minus(discountValue), rate);
  return { rate, base, vat: vatAmount, total, discount: discountValue };
};

/** Totales del documento: suma de las líneas ya redondeadas, sin volver a redondear. */
export const saleTotals = (lines) => ({
  subtotal: sumMoney(lines.map((l) => l.base)),
  discountTotal: sumMoney(lines.map((l) => l.discount)),
  vatTotal: sumMoney(lines.map((l) => l.vat)),
  total: sumMoney(lines.map((l) => l.total)),
});

/**
 * Pagos de un cobro (decisión 5): la suma cubre el total; lo que no es efectivo no supera el total; el
 * cambio sale del efectivo. Devuelve { change } (Decimal) o { error }.
 */
export const checkPayments = (payments, total) => {
  if (!payments.length) return { error: "Registra al menos un pago." };
  const paid = sumMoney(payments.map((p) => p.amount));
  const cash = sumMoney(payments.filter((p) => p.method === "CASH").map((p) => p.amount));
  const nonCash = paid.minus(cash);
  if (moneyLt(paid, total)) return { error: `Los pagos (${paid.toFixed(2)}) no cubren el total (${toMoney(total).toFixed(2)}).` };
  if (moneyGt(nonCash, total)) return { error: "Lo pagado con tarjeta, transferencia u otro medio no puede superar el total." };
  const change = paid.minus(total);
  if (moneyGt(change, cash)) return { error: "El cambio solo puede salir del efectivo." };
  return { change };
};

/**
 * Lo que una nota crédito acredita de una línea (decisión 13). `line`: { total, quantity, vatRate };
 * `previous`: { amount, quantity } ya acreditados por notas anteriores; `request`: { quantity, amount }.
 * Devuelve { quantity, base, vat, total } (Decimal o null) o { error }.
 */
export const creditLine = ({ concept, line, previous, request, description }) => {
  const remainingAmount = toMoney(line.total).minus(toMoney(previous.amount));
  const remainingQty = toMoney(line.quantity).minus(toMoney(previous.quantity));
  if (!remainingAmount.greaterThan(0)) return { error: `${description} ya se acreditó completa.` };
  let amount;
  let quantity = null;
  if (QUANTITY_CONCEPTS.includes(concept)) {
    quantity = request.quantity === undefined || request.quantity === null ? remainingQty : toMoney(request.quantity);
    if (!quantity.greaterThan(0)) return { error: `${description}: no quedan unidades por devolver.` };
    if (quantity.greaterThan(remainingQty)) return { error: `${description}: solo quedan ${remainingQty.toFixed(2)} unidades por devolver.` };
    // Devolver todo lo que queda acredita el resto exacto; una parte, la proporción redondeada.
    amount = quantity.equals(remainingQty) ? remainingAmount : proportionalMoney(line.total, quantity, line.quantity);
    if (amount.greaterThan(remainingAmount)) amount = remainingAmount;
  } else {
    amount = roundMoney(request.amount ?? 0);
    if (!amount.greaterThan(0)) return { error: `${description}: escribe el valor a acreditar.` };
    if (amount.greaterThan(remainingAmount)) return { error: `${description}: el valor supera lo que queda por acreditar (${remainingAmount.toFixed(2)}).` };
  }
  const { base, vat, total } = splitGross(amount, line.vatRate);
  return { quantity, base, vat, total };
};

/** ¿Faltan datos del propietario para facturarle a su nombre en el modo electrónico? (decisión 14) */
export const missingBuyerData = (owner) => {
  const missing = [];
  if (!owner) return ["el propietario"];
  if (owner.own_document_type === "OTHER") missing.push("un documento de identidad (no se factura con «Otro»)");
  if (!owner.own_email) missing.push("el correo");
  if (!owner.own_person_type) missing.push("el tipo de persona");
  if (!owner.mun_id) missing.push("el municipio");
  return missing;
};
