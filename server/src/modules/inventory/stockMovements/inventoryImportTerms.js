// Carga del inventario inicial desde Excel (fase 11, bloque C; propuesta aceptada en
// engineering/adr/0016-inventory/2026-12-24-carga-excel/): columnas de la plantilla y validación de cada
// fila, sin BD. Una fila es un lote de un producto; un producto con tres lotes ocupa tres filas.
import { PRODUCT_TYPES } from "../products/productsTerms.js";
import { decimalText, isOptionalMoney, isOptionalStock, isQuantity } from "./stockMovementsTerms.js";
import { addDaysToDateOnly, isDateOnly } from "../../../common/utils/date.utils.js";

export const IMPORT_SHEET = "Productos";
export const IMPORT_MAX_ROWS = 1000;
export const IMPORT_MAX_BYTES = 700 * 1024;
export const IMPORT_SUPPLIER = "Inventario inicial";
export const MAX_REPORTED_ERRORS = 200;

/** Columnas de la plantilla, en orden. `required` es para todas las filas; lote y vencimiento dependen del tipo. */
export const IMPORT_COLUMNS = Object.freeze([
  { key: "code", header: "Código", width: 14, max: 40 },
  { key: "name", header: "Nombre", width: 32, max: 120, required: true },
  { key: "presentation", header: "Presentación", width: 20, max: 80 },
  { key: "type", header: "Tipo", width: 16, required: true },
  { key: "unit", header: "Unidad", width: 12, required: true },
  { key: "minStock", header: "Stock mínimo", width: 13 },
  { key: "salePrice", header: "Precio de venta con IVA", width: 22 },
  { key: "vat", header: "IVA", width: 11 },
  { key: "vaccine", header: "Vacuna del catálogo", width: 24 },
  { key: "lotNumber", header: "Lote", width: 14, max: 60 },
  { key: "expiryDate", header: "Vencimiento", width: 14 },
  { key: "quantity", header: "Cantidad", width: 11, required: true },
  { key: "unitCost", header: "Costo unitario", width: 14 },
]);

const HEADER_OF = Object.fromEntries(IMPORT_COLUMNS.map((column) => [column.key, column.header]));

export const TYPE_LABELS = Object.freeze({
  [PRODUCT_TYPES.MEDICATION]: "Medicamento",
  [PRODUCT_TYPES.VACCINE]: "Vacuna",
  [PRODUCT_TYPES.MEDICAL_SUPPLY]: "Insumo",
  [PRODUCT_TYPES.RETAIL]: "Venta",
});

export const UNIT_LABELS = Object.freeze({
  UNIT: "Unidad",
  TABLET: "Tableta",
  CAPSULE: "Cápsula",
  ML: "ml",
  BOTTLE: "Frasco",
  AMPOULE: "Ampolla",
  DOSE: "Dosis",
  SACHET: "Sobre",
  BOX: "Caja",
  G: "g",
  KG: "kg",
});

export const VAT_LABELS = Object.freeze({ IVA_19: "19 %", IVA_5: "5 %", EXEMPT: "Exento", EXCLUDED: "Excluido" });

/** Minúsculas, sin tildes ni espacios repetidos: para comparar lo que escribe la clínica. */
export const normalizeText = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const lookup = (labels, extra = {}) => {
  const map = new Map(Object.entries(labels).map(([code, label]) => [normalizeText(label), code]));
  for (const [alias, code] of Object.entries(extra)) map.set(normalizeText(alias), code);
  for (const code of Object.keys(labels)) map.set(normalizeText(code), code);
  return map;
};

const TYPE_LOOKUP = lookup(TYPE_LABELS, { "Insumo médico": "MEDICAL_SUPPLY", "Producto de venta": "RETAIL" });
const UNIT_LOOKUP = lookup(UNIT_LABELS, { Unidades: "UNIT", Tabletas: "TABLET", Cápsulas: "CAPSULE", Frascos: "BOTTLE", Ampollas: "AMPOULE" });
const VAT_LOOKUP = lookup(VAT_LABELS, { "19": "IVA_19", "19%": "IVA_19", "5": "IVA_5", "5%": "IVA_5", "0": "EXEMPT" });

/** Valor de una celda de exceljs como valor simple: texto enriquecido, hipervínculo y fórmula (su resultado). */
export const cellValue = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value !== "object") return value;
  if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join("");
  if ("result" in value) return cellValue(value.result);
  if ("text" in value) return cellValue(value.text);
  return null;
};

const pad = (value) => String(value).padStart(2, "0");
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 24 * 60 * 60 * 1000;

/** Fecha "AAAA-MM-DD" desde una celda: fecha de Excel, número de serie, "dd/mm/aaaa" o "aaaa-mm-dd"; null si no se entiende. */
export const parseImportDate = (raw) => {
  const value = cellValue(raw);
  if (value === null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 1 || value > 2958465) return null;
    return parseImportDate(new Date(EXCEL_EPOCH_MS + Math.floor(value) * DAY_MS));
  }
  const text = String(value).trim();
  const latin = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const candidate = latin ? `${latin[3]}-${pad(latin[2])}-${pad(latin[1])}` : text;
  return isDateOnly(candidate) ? candidate : null;
};

/**
 * Número como texto con punto decimal: "2,5" → "2.5"; "1.200,50" → "1200.50"; "1.500" → "1500"; 1200.5 → "1200.5".
 * Devuelve el texto tal cual si no se entiende, para que la validación lo rechace.
 */
export const parseImportNumber = (raw) => {
  const value = cellValue(raw);
  if (value === null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "x";
  const text = String(value).trim().replace(/\s|\$/g, "");
  if (text.includes(",") && text.includes(".")) return text.replace(/\./g, "").replace(",", ".");
  // "1.500" o "12.000.000": puntos de miles (en Colombia el decimal va con coma).
  if (/^\d{1,3}(\.\d{3})+$/.test(text)) return text.replace(/\./g, "");
  return text.replace(",", ".");
};

const textOf = (raw) => {
  const value = cellValue(raw);
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return parseImportDate(value) ?? "";
  return String(value).trim();
};

/** true si la fila no tiene nada escrito (se ignora). */
export const isEmptyRow = (cells) => IMPORT_COLUMNS.every((_column, index) => textOf(cells[index]) === "");

/** La clave que identifica un producto en el archivo y en la clínica: el código, o el nombre con la presentación. */
export const productKey = ({ code, name, presentation }) => (code ? `code:${normalizeText(code)}` : `name:${normalizeText(name)}|${normalizeText(presentation)}`);

const checkColumns = (text, fail) => {
  for (const column of IMPORT_COLUMNS) {
    if (column.required && !text[column.key]) fail("es obligatorio.", column.key);
    if (column.max && text[column.key].length > column.max) fail(`máximo ${column.max} caracteres.`, column.key);
  }
};

const codeOf = (map, value, key, message, fail) => {
  if (!value) return null;
  const code = map.get(normalizeText(value));
  if (!code) fail(message, key);
  return code ?? null;
};

const vaccineOf = (text, type, vaccines, fail) => {
  if (!text.vaccine) return null;
  if (type && type !== PRODUCT_TYPES.VACCINE) fail("solo un producto de tipo Vacuna se liga a una vacuna del catálogo.", "vaccine");
  const vaccineId = vaccines.get(normalizeText(text.vaccine)) ?? null;
  if (!vaccineId) fail(`"${text.vaccine}" no está en el catálogo de vacunas de la clínica.`, "vaccine");
  return vaccineId;
};

const NUMBER_RULES = Object.freeze([
  { key: "quantity", valid: isQuantity, message: "debe ser un número mayor que cero, con hasta 2 decimales." },
  { key: "minStock", valid: isOptionalStock, message: "debe ser un número no negativo, con hasta 2 decimales." },
  { key: "salePrice", valid: isOptionalMoney, message: "debe ser un valor no negativo, con hasta 2 decimales." },
  { key: "unitCost", valid: isOptionalMoney, message: "debe ser un valor no negativo, con hasta 2 decimales." },
]);

const numbersOf = (raw, fail) =>
  Object.fromEntries(
    NUMBER_RULES.map(({ key, valid, message }) => {
      const value = parseImportNumber(raw[key]);
      if (value !== null && !valid(value)) fail(message, key);
      return [key, decimalText(value)];
    })
  );

const expiryOf = (text, raw, today, fail) => {
  if (!text.expiryDate) return null;
  const expiryDate = parseImportDate(raw.expiryDate);
  if (!expiryDate) fail(`"${text.expiryDate}" no es una fecha. Usa dd/mm/aaaa.`, "expiryDate");
  else if (expiryDate < today) fail("la fecha ya pasó: un lote vencido no entra al inventario.", "expiryDate");
  return expiryDate;
};

/** Una fila leída: el producto, el lote y la cantidad, con sus errores de forma. */
const parseRow = (cells, { today, vaccines }, fail) => {
  const raw = Object.fromEntries(IMPORT_COLUMNS.map((column, index) => [column.key, cells[index]]));
  const text = Object.fromEntries(IMPORT_COLUMNS.map((column) => [column.key, textOf(raw[column.key])]));
  checkColumns(text, fail);
  const type = codeOf(TYPE_LOOKUP, text.type, "type", `"${text.type}" no es un tipo. Usa Medicamento, Vacuna, Insumo o Venta.`, fail);
  const unit = codeOf(UNIT_LOOKUP, text.unit, "unit", `"${text.unit}" no es una unidad de la lista.`, fail);
  const vat = text.vat ? codeOf(VAT_LOOKUP, text.vat, "vat", `"${text.vat}" no es un IVA. Usa 19 %, 5 %, Exento o Excluido.`, fail) : "IVA_19";
  const vaccineId = vaccineOf(text, type, vaccines, fail);
  const numbers = numbersOf(raw, fail);
  const expiryDate = expiryOf(text, raw, today, fail);
  const product = { code: text.code || null, name: text.name, presentation: text.presentation || null, type, unit, minStock: numbers.minStock, salePrice: numbers.salePrice, vat, vaccineId };
  return { product, lotNumber: text.lotNumber || null, expiryDate, quantity: numbers.quantity, unitCost: numbers.unitCost };
};

/**
 * Lee y valida las filas (sin BD). `rows`: [{ row, cells }] con el número de fila de Excel. `vaccines`:
 * Map nombre normalizado → vcnId de las vacunas activas de la clínica. Devuelve las filas entendidas,
 * los errores ({ row, column, message }) y los avisos (lotes que vencen pronto, sin bloquear).
 */
export const validateImportRows = (rows, { today, expiryDays, vaccines = new Map() }) => {
  const errors = [];
  const warnings = [];
  const items = [];
  const firstOfProduct = new Map();
  const seenLots = new Map();
  const soon = addDaysToDateOnly(today, expiryDays);

  for (const { row, cells } of rows) {
    const fail = (message, key) => errors.push({ row, column: key ? HEADER_OF[key] : null, message });
    const before = errors.length;
    const parsed = parseRow(cells, { today, vaccines }, fail);
    const key = productKey(parsed.product);
    const first = firstOfProduct.get(key);
    if (first && parsed.product.type && (first.product.type !== parsed.product.type || first.product.unit !== parsed.product.unit)) {
      fail(`el mismo producto aparece en la fila ${first.row} con otro tipo o unidad.`, "type");
    }
    if (!first && parsed.product.name) firstOfProduct.set(key, { row, product: parsed.product });
    if (errors.length > before) continue;
    const lotKey = `${key}|${normalizeText(parsed.lotNumber)}|${parsed.expiryDate ?? ""}`;
    if (seenLots.has(lotKey)) {
      fail(`el mismo producto y lote ya está en la fila ${seenLots.get(lotKey)}.`, "lotNumber");
      continue;
    }
    seenLots.set(lotKey, row);
    if (parsed.expiryDate && parsed.expiryDate <= soon) warnings.push({ row, column: HEADER_OF.expiryDate, message: `vence pronto (${parsed.expiryDate}).` });
    items.push({ row, key, ...parsed, product: firstOfProduct.get(key)?.product ?? parsed.product });
  }
  return { items, errors, warnings };
};

/**
 * Lote y vencimiento según si el producto maneja lotes (el del archivo por su tipo, o el guardado si ya
 * existe). Devuelve el error de la fila o null.
 */
export const lotProblem = (item, tracksLots) => {
  if (tracksLots && (!item.lotNumber || !item.expiryDate)) return { row: item.row, column: HEADER_OF.lotNumber, message: "este producto maneja lotes: escribe el lote y su vencimiento." };
  if (!tracksLots && (item.lotNumber || item.expiryDate)) return { row: item.row, column: HEADER_OF.lotNumber, message: "este producto no maneja lotes: deja vacíos el lote y el vencimiento." };
  return null;
};

/** "Fila 14, Vencimiento: la fecha ya pasó." */
export const errorText = (error) => {
  const where = error.column ? `Fila ${error.row}, ${error.column}` : `Fila ${error.row}`;
  return `${where}: ${error.message}`;
};

