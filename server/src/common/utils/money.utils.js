// Aritmética monetaria (DEC-024): importes con Prisma.Decimal, nunca Number. Es el único archivo del
// servidor que redondea: medio hacia arriba (ROUND_HALF_UP), por línea antes de sumar. Lo vigila
// test/common/floatingPoint.guard.test.js.
//
// IVA (ADR-0017, decisión 3): el precio que se escribe es el final, con IVA incluido. La base de cada
// línea es precio ÷ (1 + tarifa), redondeada; el IVA es la diferencia. Así el total de la línea es
// siempre el precio cobrado y el del documento, la suma de lo impreso.
import { Prisma } from "@prisma/client";

const { Decimal } = Prisma;
const SCALE = 2;
const HUNDRED = new Decimal(100);

// DECIMAL(18,2): hasta 16 enteros y 2 decimales.
const MONEY_PATTERN = /^\d{1,16}(\.\d{1,2})?$/;

/** Tratamientos de IVA (ck_products_vat, ck_services_vat) y su tarifa en porcentaje. */
export const VAT_RATES = Object.freeze({ IVA_19: "19", IVA_5: "5", EXEMPT: "0", EXCLUDED: "0" });
export const VAT_TREATMENTS = Object.freeze(Object.keys(VAT_RATES));
export const VAT_DEFAULT = "IVA_19";

const asText = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim().replace(",", ".");
  return value.toString();
};

/** ¿Es un importe no negativo con hasta dos decimales? ("1234.5" y "1234,50" sí; "-1", "1.234" no). */
export const isMoneyText = (value) => MONEY_PATTERN.test(asText(value));

/** Importe opcional: vacío o un importe válido. */
export const isOptionalMoneyText = (value) => value === undefined || value === null || value === "" || isMoneyText(value);

/** Decimal desde un texto, un Decimal de la BD o null (0). Sin redondear. */
export const toMoney = (value) => {
  const text = asText(value);
  return new Decimal(text === "" ? 0 : text);
};

/** Redondeo único: dos decimales, medio hacia arriba. */
export const roundMoney = (value) => toMoney(value).toDecimalPlaces(SCALE, Decimal.ROUND_HALF_UP);

/** Texto canónico con dos decimales ("1234.50") para Prisma y la API. */
export const moneyText = (value) => roundMoney(value).toFixed(SCALE);

/** Texto canónico o null si viene vacío. */
export const optionalMoneyText = (value) => (asText(value) === "" ? null : moneyText(value));

/** Suma de importes ya redondeados, sin volver a redondear. */
export const sumMoney = (values) => values.reduce((acc, value) => acc.plus(toMoney(value)), new Decimal(0));

/** Parte porcentual de una base, redondeada en esa línea. */
export const percentOf = (base, percent) => roundMoney(toMoney(base).times(toMoney(percent)).dividedBy(HUNDRED));

/** cantidad × precio unitario, redondeado en la línea (la cantidad admite dos decimales). */
export const multiplyMoney = (quantity, unitPrice) => roundMoney(toMoney(quantity).times(toMoney(unitPrice)));

/** Tarifa de IVA (porcentaje como Decimal) de un tratamiento; 0 si la clínica no es responsable de IVA. */
export const vatRateOf = (treatment, vatResponsible) => {
  if (!vatResponsible) return new Decimal(0);
  const rate = VAT_RATES[treatment];
  if (rate === undefined) throw new Error(`Tratamiento de IVA desconocido: ${treatment}`);
  return new Decimal(rate);
};

/**
 * Separa un importe con IVA incluido en base e IVA: base = bruto × 100 ÷ (100 + tarifa), redondeada;
 * IVA = bruto − base. `gross` y `ratePercent` como texto o Decimal. Devuelve Decimales.
 */
export const splitGross = (gross, ratePercent) => {
  const total = roundMoney(gross);
  const rate = toMoney(ratePercent);
  if (rate.isZero()) return { base: total, vat: new Decimal(0), total };
  const base = roundMoney(total.times(HUNDRED).dividedBy(HUNDRED.plus(rate)));
  return { base, vat: total.minus(base), total };
};

/**
 * Parte proporcional de un importe: total × parte ÷ todo, redondeada. La usa la nota crédito para
 * devolver unas unidades de una línea (cuando devuelve todo lo que queda, usa el resto exacto).
 */
export const proportionalMoney = (total, part, whole) => {
  const wholeValue = toMoney(whole);
  if (wholeValue.isZero()) return new Decimal(0);
  return roundMoney(toMoney(total).times(toMoney(part)).dividedBy(wholeValue));
};

/** ¿a ≥ b? / ¿a > b? / ¿a < b? sobre importes. */
export const moneyGte = (a, b) => toMoney(a).greaterThanOrEqualTo(toMoney(b));
export const moneyGt = (a, b) => toMoney(a).greaterThan(toMoney(b));
export const moneyLt = (a, b) => toMoney(a).lessThan(toMoney(b));
