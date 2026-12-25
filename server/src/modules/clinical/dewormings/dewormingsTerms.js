// Reglas puras de la desparasitación, sin BD (ADR-0021): campos y sus columnas, tipos y vías, la próxima
// fecha sugerida por tipo, el producto del inventario o escrito (DOM-32), la cantidad con 2 decimales y
// el peso. Las cantidades se tratan como texto o Prisma.Decimal, nunca como número de punto flotante.
import { Prisma } from "@prisma/client";
import { addDaysToDateOnly } from "../../../common/utils/date.utils.js";
import { decimalText, isQuantity, toDecimal } from "../../inventory/stockMovements/stockMovementsTerms.js";

const { Decimal } = Prisma;

/** Tipo de desparasitación (ck_dewormings_type). */
export const DEWORMING_TYPES = Object.freeze({ INTERNAL: "INTERNAL", EXTERNAL: "EXTERNAL", BOTH: "BOTH" });
/** Vía de administración (ck_dewormings_route). */
export const DEWORMING_ROUTES = Object.freeze(["ORAL", "TOPICAL", "INJECTABLE", "OTHER"]);

export const QUANTITY_MAX = "999";
export const WEIGHT_MAX = "150";
export const PRODUCT_OTHER_MIN = 2;
export const PRODUCT_OTHER_MAX = 150;
/** Días por defecto de la próxima fecha (tbl_clinics.cli_deworm_*_days) y sus límites. */
export const DEFAULT_DAYS = Object.freeze({ internal: 90, external: 30 });
export const DAYS_RANGE = Object.freeze([7, 365]);

/** Campos de la desparasitación: nombre en la API, columna, tipo y tope de texto. */
export const DEWORMING_FIELDS = Object.freeze([
  { field: "type", column: "dwm_type", type: "code", label: "El tipo" },
  { field: "lotId", column: "plt_id", type: "id", label: "El lote del inventario" },
  { field: "quantity", column: "dwm_quantity", type: "quantity", label: "La cantidad usada" },
  { field: "productOther", column: "dwm_product_other", type: "text", max: PRODUCT_OTHER_MAX, label: "El nombre del producto" },
  { field: "dose", column: "dwm_dose", type: "text", max: 120, label: "La dosis" },
  { field: "route", column: "dwm_route", type: "code", label: "La vía" },
  { field: "weightKg", column: "dwm_weight_kg", type: "weight", label: "El peso" },
  { field: "nextDate", column: "dwm_next_date", type: "date", label: "La próxima fecha" },
  { field: "observations", column: "dwm_observations", type: "text", max: 1000, label: "Las observaciones" },
]);

const asText = (value) => {
  if (typeof value === "string") return value.trim().replace(",", ".");
  return typeof value === "number" ? String(value) : "";
};

/** Cantidad usada: mayor que cero, hasta 999 y con hasta dos decimales ("0,5" vale "0.5"). */
export const isDewormingQuantity = (value) => isQuantity(value) && toDecimal(asText(value)).lessThanOrEqualTo(QUANTITY_MAX) && toDecimal(asText(value)).greaterThanOrEqualTo("0.01");

const WEIGHT_PATTERN = /^\d{1,3}(\.\d{1,3})?$/;

/** Peso del día en kg: de 0,01 a 150 con hasta tres decimales. */
export const isWeight = (value) => {
  const text = asText(value);
  if (!WEIGHT_PATTERN.test(text)) return false;
  const weight = new Decimal(text);
  return weight.greaterThanOrEqualTo("0.01") && weight.lessThanOrEqualTo(WEIGHT_MAX);
};

/** Texto canónico del peso ("4.500"), o null. */
export const weightText = (value) => {
  const text = asText(value);
  return text ? new Decimal(text).toFixed(3) : null;
};

/** Texto canónico de la cantidad ("1.00"), o null. */
export const quantityText = (value) => decimalText(value);

/**
 * Próxima fecha sugerida (ADR-0021, decisión 3): atención más los días de la clínica para la interna o la
 * externa, y el menor de los dos si es de ambos tipos. `days`: { internal, external }.
 */
export const suggestedNextDate = (attendedDay, type, days) => {
  const internal = days?.internal ?? DEFAULT_DAYS.internal;
  const external = days?.external ?? DEFAULT_DAYS.external;
  if (type === DEWORMING_TYPES.INTERNAL) return addDaysToDateOnly(attendedDay, internal);
  if (type === DEWORMING_TYPES.EXTERNAL) return addDaysToDateOnly(attendedDay, external);
  if (type === DEWORMING_TYPES.BOTH) return addDaysToDateOnly(attendedDay, Math.min(internal, external));
  return null;
};

/** Dos años después de la atención ("AAAA-MM-DD"): la próxima fecha va antes. */
export const nextDateLimit = (attendedDay) => `${Number(attendedDay.slice(0, 4)) + 2}${attendedDay.slice(4)}`;

/** Problema de la próxima fecha frente al día de atención, o null. Fechas "AAAA-MM-DD". */
export const nextDateProblem = (nextDate, attendedDay) => {
  if (!nextDate) return null;
  if (nextDate <= attendedDay) return "La próxima desparasitación debe ser posterior a la atención.";
  if (nextDate >= nextDateLimit(attendedDay)) return "La próxima desparasitación debe ser antes de dos años.";
  return null;
};

/**
 * Producto del inventario o escrito, uno de los dos (DOM-32): con lote va la cantidad y no el nombre;
 * sin lote, el nombre y no la cantidad. Devuelve el mensaje del problema, o null.
 */
export const productProblem = ({ plt_id: lotId, dwm_quantity: quantity, dwm_product_other: other }) => {
  if (Boolean(lotId) === Boolean(other)) return "Elige el producto del inventario o escribe su nombre: uno de los dos.";
  if (lotId && !quantity) return "Escribe la cantidad usada del producto.";
  if (!lotId && quantity) return "La cantidad usada va solo con un producto del inventario.";
  return null;
};

/** ¿El tipo cubre la desparasitación `kind` (INTERNAL o EXTERNAL)? La de ambos tipos cubre las dos. */
export const coversType = (type, kind) => type === kind || type === DEWORMING_TYPES.BOTH;
