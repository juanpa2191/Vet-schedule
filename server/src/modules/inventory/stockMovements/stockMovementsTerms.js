// Reglas puras del inventario (ADR-0016), sin BD: tipos de movimiento y su signo, cantidades decimales
// exactas (Prisma.Decimal, nunca Number), orden de salida por vencimiento (FEFO) y alertas.
import { Prisma } from "@prisma/client";
import { addDaysToDateOnly } from "../../../common/utils/date.utils.js";

const { Decimal } = Prisma;

/** Tipos de movimiento (ck_stock_movements_type). */
export const MOVEMENT_TYPES = Object.freeze({
  ENTRY: "ENTRY",
  ENTRY_VOID: "ENTRY_VOID",
  VACCINATION: "VACCINATION",
  VACCINATION_VOID: "VACCINATION_VOID",
  PATIENT_USE: "PATIENT_USE",
  INTERNAL_USE: "INTERNAL_USE",
  DISPENSE: "DISPENSE",
  ADJUST_IN: "ADJUST_IN",
  ADJUST_OUT: "ADJUST_OUT",
  WRITE_OFF: "WRITE_OFF",
  // Caja y facturación (ADR-0017, decisión 8): la venta resta y la devolución de una nota crédito suma.
  SALE: "SALE",
  SALE_RETURN: "SALE_RETURN",
  // Desparasitación (ADR-0021, decisión 5): cerrar resta la cantidad usada y anular la devuelve.
  DEWORMING: "DEWORMING",
  DEWORMING_VOID: "DEWORMING_VOID",
});

/** Los que suman al stock (ck_stock_movements_sign); el resto resta. */
const INBOUND = new Set([MOVEMENT_TYPES.ENTRY, MOVEMENT_TYPES.VACCINATION_VOID, MOVEMENT_TYPES.ADJUST_IN, MOVEMENT_TYPES.SALE_RETURN, MOVEMENT_TYPES.DEWORMING_VOID]);

/** Salidas que registra quien tiene `inventory.exits.create` (ADR-0016, decisión 7). */
export const EXIT_TYPES = Object.freeze([MOVEMENT_TYPES.PATIENT_USE, MOVEMENT_TYPES.INTERNAL_USE, MOVEMENT_TYPES.DISPENSE]);

/** Ajustes y bajas, de `inventory.adjustments.create`, con motivo obligatorio. */
export const ADJUSTMENT_TYPES = Object.freeze([MOVEMENT_TYPES.ADJUST_IN, MOVEMENT_TYPES.ADJUST_OUT, MOVEMENT_TYPES.WRITE_OFF]);

export const isInbound = (type) => INBOUND.has(type);

// DECIMAL(12,2): hasta 10 enteros y 2 decimales. Importes: DECIMAL(18,2) (DEC-024).
const QUANTITY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;
const MONEY_PATTERN = /^\d{1,16}(\.\d{1,2})?$/;

const asText = (value) => {
  if (typeof value === "string") return value.trim().replace(",", ".");
  return typeof value === "number" ? String(value) : "";
};

/** Cantidad válida: texto con hasta dos decimales y mayor que cero ("2,5" se acepta como "2.5"). */
export const isQuantity = (value) => QUANTITY_PATTERN.test(asText(value)) && new Decimal(asText(value)).greaterThan(0);

/** Importe opcional válido (costo, precio): vacío, o texto no negativo con hasta dos decimales. */
export const isOptionalMoney = (value) => value === undefined || value === null || value === "" || MONEY_PATTERN.test(asText(value));

/** Stock mínimo opcional: vacío o una cantidad no negativa. */
export const isOptionalStock = (value) => value === undefined || value === null || value === "" || QUANTITY_PATTERN.test(asText(value));

/** Texto canónico ("2.50") de una cantidad o importe ya validado; null si viene vacío. */
export const decimalText = (value) => {
  const text = asText(value);
  return text ? new Decimal(text).toFixed(2) : null;
};

/** Decimal a partir de lo que guarda la BD o de un texto ya validado. */
export const toDecimal = (value) => new Decimal(value === null || value === undefined || value === "" ? 0 : (value.toString?.() ?? value));

/** Cantidad con el signo de su tipo, como texto para Prisma ("-1.00"). */
export const signedQuantity = (type, quantity) => {
  const amount = toDecimal(quantity).abs();
  return (isInbound(type) ? amount : amount.negated()).toFixed(2);
};

/** Suma de cantidades (Decimal); la usan el stock de un lote y el de un producto. */
export const sumQuantities = (values) => values.reduce((acc, value) => acc.plus(toDecimal(value)), new Decimal(0));

/** Mensaje cuando la salida deja el lote negativo, o null. `lot` es la fila del lote. */
export const stockProblem = (available, requested, lot) => {
  if (toDecimal(available).greaterThanOrEqualTo(toDecimal(requested))) return null;
  const amount = toDecimal(available).toFixed(2);
  return lot?.plt_is_default ? `Solo hay ${amount} disponibles.` : `El lote ${lot?.plt_number ?? ""} tiene ${amount} disponibles.`;
};

/** Nombre del lote para mensajes: número, o "sin lote" para el lote interno. */
export const lotLabel = (lot) => (lot?.plt_is_default ? "sin lote" : (lot?.plt_number ?? ""));

/** Fecha "AAAA-MM-DD" de un vencimiento (Date de Prisma o texto). */
const expiryText = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : (value ?? null));

/** ¿El lote está vencido el día `today` ("AAAA-MM-DD")? El lote interno no vence. */
export const isExpired = (lot, today) => {
  const expiry = expiryText(lot.plt_expiry_date);
  return Boolean(expiry) && expiry < today;
};

/** ¿Vence dentro de los próximos `days` días (sin estar vencido)? */
export const isExpiring = (lot, today, days) => {
  const expiry = expiryText(lot.plt_expiry_date);
  return Boolean(expiry) && expiry >= today && expiry <= addDaysToDateOnly(today, days);
};

/** FEFO: el que vence primero arriba; el lote interno (sin vencimiento) al final; luego por número e id. */
export const fefoSort = (lots) =>
  [...lots].sort((a, b) => {
    const ea = expiryText(a.plt_expiry_date) ?? "9999-12-31";
    const eb = expiryText(b.plt_expiry_date) ?? "9999-12-31";
    if (ea !== eb) return ea < eb ? -1 : 1;
    return String(a.plt_number ?? "").localeCompare(String(b.plt_number ?? "")) || String(a.plt_id).localeCompare(String(b.plt_id));
  });

/**
 * Estado de un producto a partir de sus lotes con su stock (ADR-0016, decisión 10):
 * stock total, stock sin vencer, próximo vencimiento con existencias y las tres alertas.
 * `lots`: [{ plt_id, plt_number, plt_expiry_date, plt_is_default, stock }].
 */
export const productStatus = ({ lots, minStock, today, expiryDays }) => {
  const withStock = lots.filter((lot) => toDecimal(lot.stock).greaterThan(0));
  const usable = withStock.filter((lot) => !isExpired(lot, today));
  const stock = sumQuantities(lots.map((lot) => lot.stock));
  const usableStock = sumQuantities(usable.map((lot) => lot.stock));
  const expiringLots = usable.filter((lot) => isExpiring(lot, today, expiryDays)).length;
  const expiredLots = withStock.length - usable.length;
  const nearest = fefoSort(usable).find((lot) => lot.plt_expiry_date);
  const hasMin = minStock !== null && minStock !== undefined;
  return {
    stock: stock.toFixed(2),
    usableStock: usableStock.toFixed(2),
    nearestExpiry: nearest ? expiryText(nearest.plt_expiry_date) : null,
    expiringLots,
    expiredLots,
    low: hasMin && usableStock.lessThanOrEqualTo(toDecimal(minStock)),
    expiring: expiringLots > 0,
    expired: expiredLots > 0,
  };
};

/** Filtros de alerta del listado de productos. */
export const ALERTS = Object.freeze({ LOW: "LOW", EXPIRING: "EXPIRING", EXPIRED: "EXPIRED" });

export const matchesAlert = (status, alert) =>
  (alert === ALERTS.LOW && status.low) || (alert === ALERTS.EXPIRING && status.expiring) || (alert === ALERTS.EXPIRED && status.expired);
