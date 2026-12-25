// Carga del inventario inicial desde Excel (fase 11, bloque C; propuesta aceptada en
// engineering/adr/0016-inventory/2026-12-24-carga-excel/). Plantilla con listas, vista previa sin guardar
// y confirmación todo o nada: crea los productos que faltan, sus lotes y UNA entrada "Inventario inicial".
// Un producto que ya existe (mismo código, o mismo nombre y presentación) no cambia: solo recibe stock.
// El archivo viaja en base64 y se lee dos veces (vista previa y confirmación); no se guarda.
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { prisma } from "../../../common/configs/prismaClient.js";
import { ACTIVE_STATUS } from "../../../common/constants/status.constants.js";
import { withLockedTransaction } from "../../../common/services/transaction.service.js";
import { runIdempotent } from "../../../common/services/idempotency.service.js";
import { httpError } from "../../../common/utils/httpError.utils.js";
import { clinicInventoryCalendar, insertProduct } from "../products/products.service.js";
import { defaultTracksLots } from "../products/productsTerms.js";
import { insertEntry } from "./stockMovements.service.js";
import { sumQuantities } from "./stockMovementsTerms.js";
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  IMPORT_SHEET,
  IMPORT_SUPPLIER,
  isEmptyRow,
  lotProblem,
  MAX_REPORTED_ERRORS,
  normalizeText,
  productKey,
  TYPE_LABELS,
  UNIT_LABELS,
  validateImportRows,
  VAT_LABELS,
} from "./inventoryImportTerms.js";

const TEMPLATE_ROWS = IMPORT_MAX_ROWS + 1;
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const FILE_NAME_MAX = 120;
const PREVIEW_LINES = 100;
const PREVIEW_WARNINGS = 50;
const columnLetter = (key) => String.fromCodePoint(65 + IMPORT_COLUMNS.findIndex((column) => column.key === key));

// ---------------------------------------------------------------------------------------------
// Plantilla.
// ---------------------------------------------------------------------------------------------

const INSTRUCTIONS = [
  "Cómo llenar la plantilla del inventario inicial",
  "",
  "1. Escribe una fila por cada lote. Un producto con tres lotes ocupa tres filas con los mismos datos del producto.",
  "2. Obligatorios: Nombre, Tipo, Unidad y Cantidad. Lote y Vencimiento son obligatorios salvo en el tipo Venta.",
  "3. Tipo, Unidad, IVA y Vacuna del catálogo se eligen de la lista de la celda. Si dejas el IVA vacío, queda 19 %.",
  "4. Vencimiento en formato dd/mm/aaaa. Un lote vencido no entra.",
  "5. Cantidad, Stock mínimo, Precio y Costo con hasta dos decimales (2,5 o 2.5).",
  "6. Un producto que ya existe (mismo código, o mismo nombre y presentación) no se modifica: solo recibe su stock.",
  `7. Hasta ${IMPORT_MAX_ROWS.toLocaleString("es-CO")} filas y 700 KB por archivo. Solo se lee la hoja "${IMPORT_SHEET}".`,
  "8. Antes de guardar, la app muestra una vista previa con los errores fila por fila. Si hay un error, no se guarda nada.",
];

const listValidation = (formula) => ({ type: "list", allowBlank: true, showErrorMessage: true, errorTitle: "Valor no válido", error: "Elige un valor de la lista.", formulae: [formula] });

/** Plantilla .xlsx: hoja "Productos" con encabezados y listas, hoja "Instrucciones" y la hoja oculta de listas. */
export const buildImportTemplate = async (ctx) => {
  const vaccines = await prisma.tbl_vaccines.findMany({ where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { vcn_name: true }, orderBy: { vcn_name: "asc" }, take: 500 });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Historia Clínica Veterinaria";
  const sheet = workbook.addWorksheet(IMPORT_SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = IMPORT_COLUMNS.map((column) => ({ header: column.header, key: column.key, width: column.width }));
  sheet.getRow(1).font = { bold: true };
  const help = workbook.addWorksheet("Instrucciones");
  help.getColumn(1).width = 110;
  INSTRUCTIONS.forEach((line, index) => {
    help.getCell(index + 1, 1).value = line;
  });
  help.getRow(1).font = { bold: true, size: 13 };

  const lists = workbook.addWorksheet("Listas", { state: "veryHidden" });
  const columns = [Object.values(TYPE_LABELS), Object.values(UNIT_LABELS), Object.values(VAT_LABELS), vaccines.map((row) => row.vcn_name)];
  columns.forEach((values, col) => values.forEach((value, row) => (lists.getCell(row + 1, col + 1).value = value)));
  const range = (col, count) => `Listas!$${String.fromCodePoint(65 + col)}$1:$${String.fromCodePoint(65 + col)}$${Math.max(count, 1)}`;
  const validations = [
    ["type", range(0, columns[0].length)],
    ["unit", range(1, columns[1].length)],
    ["vat", range(2, columns[2].length)],
    ...(vaccines.length ? [["vaccine", range(3, vaccines.length)]] : []),
  ];
  for (const [key, formula] of validations) {
    const letter = columnLetter(key);
    sheet.dataValidations.add(`${letter}2:${letter}${TEMPLATE_ROWS}`, listValidation(formula));
  }
  sheet.getColumn(columnLetter("expiryDate")).numFmt = "dd/mm/yyyy";
  return Buffer.from(await workbook.xlsx.writeBuffer());
};

// ---------------------------------------------------------------------------------------------
// Lectura.
// ---------------------------------------------------------------------------------------------

/** El archivo como Buffer: base64 o data URL, hasta 700 KB, con la firma de un .xlsx (zip). */
export const decodeImportFile = (file) => {
  const base64 = String(file ?? "")
    .replace(/^data:[\w/+.-]+;base64,/, "")
    .replace(/\s/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw httpError(400, "Sube el archivo de Excel (.xlsx).");
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > IMPORT_MAX_BYTES) throw httpError(400, "El archivo pesa más de 700 KB. Divídelo en dos y cárgalos por separado.");
  if (buffer.length < ZIP_MAGIC.length || !buffer.subarray(0, ZIP_MAGIC.length).equals(ZIP_MAGIC)) throw httpError(400, "El archivo no es un Excel .xlsx. Guárdalo como \"Libro de Excel\" y vuelve a subirlo.");
  return buffer;
};

/** Filas con datos de la hoja "Productos" (o la primera): [{ row, cells }], hasta 1.000. */
export const readImportRows = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw httpError(400, "No se pudo leer el archivo. Ábrelo en Excel, guárdalo como .xlsx y vuelve a subirlo.");
  }
  const sheet = workbook.getWorksheet(IMPORT_SHEET) ?? workbook.worksheets[0];
  if (!sheet) throw httpError(400, "El archivo no tiene hojas.");
  const headers = IMPORT_COLUMNS.map((_column, index) => normalizeText(sheet.getRow(1).getCell(index + 1).text));
  if (IMPORT_COLUMNS.some((column, index) => headers[index] !== normalizeText(column.header))) {
    throw httpError(400, "El archivo no tiene las columnas de la plantilla. Descarga la plantilla y copia los datos en ella sin mover las columnas.");
  }
  const rows = [];
  for (let number = 2; number <= sheet.rowCount; number += 1) {
    const cells = IMPORT_COLUMNS.map((_column, index) => sheet.getRow(number).getCell(index + 1).value);
    if (isEmptyRow(cells)) continue;
    if (rows.length >= IMPORT_MAX_ROWS) throw httpError(400, `El archivo tiene más de ${IMPORT_MAX_ROWS.toLocaleString("es-CO")} filas. Divídelo en dos y cárgalos por separado.`);
    rows.push({ row: number, cells });
  }
  if (rows.length === 0) throw httpError(400, "El archivo no tiene filas para cargar.");
  return rows;
};

// ---------------------------------------------------------------------------------------------
// Análisis contra la clínica (el mismo en la vista previa y, bajo bloqueo, al confirmar).
// ---------------------------------------------------------------------------------------------

const PRODUCT_MATCH_SELECT = Object.freeze({ prd_id: true, prd_name: true, prd_code: true, prd_presentation: true, prd_tracks_lots: true, sta_id: true });

const loadExisting = async (db, items, ctx) => {
  const codes = [...new Set(items.map((item) => item.product.code).filter(Boolean))];
  const names = [...new Set(items.map((item) => item.product.name))];
  const rows = await db.tbl_products.findMany({
    where: { cli_id: ctx.cliId, OR: [...(codes.length ? [{ prd_code: { in: codes } }] : []), { prd_name: { in: names } }] },
    select: PRODUCT_MATCH_SELECT,
  });
  const byKey = new Map();
  for (const row of rows) {
    if (row.prd_code) byKey.set(productKey({ code: row.prd_code }), row);
    byKey.set(productKey({ name: row.prd_name, presentation: row.prd_presentation }), row);
  }
  return (product) => byKey.get(productKey(product)) ?? byKey.get(productKey({ name: product.name, presentation: product.presentation })) ?? null;
};

/** Ubica la fila en un producto existente o en uno nuevo del archivo; devuelve si ese producto maneja lotes. */
const placeItem = (item, found, plan, errors) => {
  if (found) {
    if (found.sta_id !== ACTIVE_STATUS) errors.push({ row: item.row, column: "Nombre", message: `${found.prd_name} está inactivo: actívalo antes de cargar su stock.` });
    plan.existing.set(found.prd_id, found);
    item.prdId = found.prd_id;
    return Boolean(found.prd_tracks_lots);
  }
  const nameKey = productKey({ name: item.product.name, presentation: item.product.presentation });
  const other = plan.newByName.get(nameKey);
  if (other && other !== item.key) errors.push({ row: item.row, column: "Código", message: "otro producto del archivo tiene el mismo nombre y presentación con otro código." });
  plan.newByName.set(nameKey, item.key);
  if (!plan.created.has(item.key)) plan.created.set(item.key, { product: item.product, tracksLots: defaultTracksLots(item.product.type) });
  return plan.created.get(item.key).tracksLots;
};

/** Valida el archivo contra la clínica: productos nuevos o existentes, lotes según cada producto. */
const analyze = async (rows, ctx, db) => {
  const { today, expiryDays } = await clinicInventoryCalendar(ctx, db);
  const vaccineRows = await db.tbl_vaccines.findMany({ where: { cli_id: ctx.cliId, sta_id: ACTIVE_STATUS }, select: { vcn_id: true, vcn_name: true } });
  const vaccines = new Map(vaccineRows.map((row) => [normalizeText(row.vcn_name), row.vcn_id]));
  const { items, errors, warnings } = validateImportRows(rows, { today, expiryDays, vaccines });
  const match = await loadExisting(db, items, ctx);
  const plan = { existing: new Map(), created: new Map(), newByName: new Map() };
  for (const item of items) {
    const tracksLots = placeItem(item, match(item.product), plan, errors);
    const problem = lotProblem(item, tracksLots);
    if (problem) errors.push(problem);
  }
  errors.sort((a, b) => a.row - b.row);
  return { today, items, errors, warnings, existing: plan.existing, created: plan.created };
};

const summaryOf = ({ items, existing, created }) => ({
  rows: items.length,
  newProducts: created.size,
  existingProducts: existing.size,
  units: sumQuantities(items.map((item) => item.quantity)).toFixed(2),
});

/** Vista previa sin guardar: resumen, errores fila por fila, avisos y las primeras filas entendidas. */
export const previewImport = async ({ file }, ctx) => {
  const rows = await readImportRows(decodeImportFile(file));
  const result = await analyze(rows, ctx, prisma);
  return {
    summary: summaryOf(result),
    errorCount: result.errors.length,
    errors: result.errors.slice(0, MAX_REPORTED_ERRORS),
    warnings: result.warnings.slice(0, PREVIEW_WARNINGS),
    lines: result.items.slice(0, PREVIEW_LINES).map((item) => ({
      row: item.row,
      name: item.product.name,
      presentation: item.product.presentation,
      isNew: !item.prdId,
      lotNumber: item.lotNumber,
      expiryDate: item.expiryDate,
      quantity: item.quantity,
    })),
  };
};

const IMPORT_IDEMPOTENCY = Object.freeze({
  model: "tbl_stock_entries",
  keyField: "sen_idempotency_key",
  hashField: "sen_idempotency_hash",
  ownerField: "sen_create_by",
  replay: (row) => ({ message: "Inventario cargado.", senId: row.sen_id }),
});

const rejectErrors = (errors) => {
  if (errors.length === 0) return;
  const count = errors.length === 1 ? "un error" : `${errors.length} errores`;
  throw httpError(400, `El archivo tiene ${count}: no se guardó nada. Corrígelos y vuelve a subirlo.`, {
    errors: errors.slice(0, MAX_REPORTED_ERRORS),
  });
};

const cleanFileName = (fileName) => (String(fileName ?? "").trim() || "inventario.xlsx").slice(0, FILE_NAME_MAX);

/**
 * Confirma la carga: valida otra vez bajo el bloqueo de la clínica (una carga a la vez) y de los productos
 * existentes, crea los nuevos y registra una sola entrada. Todo o nada.
 */
export const confirmImport = async ({ file, fileName, ctx, idempotencyKey }) => {
  const buffer = decodeImportFile(file);
  const rows = await readImportRows(buffer);
  const name = cleanFileName(fileName);
  return runIdempotent({
    target: IMPORT_IDEMPOTENCY,
    key: idempotencyKey,
    ownerId: ctx.useId,
    payload: { file: createHash("sha256").update(buffer).digest("hex") },
    execute: async (idempotencyData) => {
      const first = await analyze(rows, ctx, prisma);
      rejectErrors(first.errors);
      const productIds = [...first.existing.keys()];
      return withLockedTransaction({ CLINICA: ctx.cliId, ...(productIds.length ? { PRODUCTO: productIds } : {}) }, async (tx) => {
        const plan = await analyze(rows, ctx, tx);
        rejectErrors(plan.errors);
        const extra = [...plan.existing.keys()].filter((id) => !productIds.includes(id));
        if (extra.length) throw httpError(409, "Los productos cambiaron mientras se cargaba el archivo. Vuelve a intentarlo.");
        const products = new Map(plan.existing);
        const idsByKey = new Map();
        for (const [key, { product, tracksLots }] of plan.created) {
          const columns = {
            prd_name: product.name,
            prd_type: product.type,
            prd_unit: product.unit,
            prd_presentation: product.presentation,
            prd_brand: null,
            prd_code: product.code,
            prd_min_stock: product.minStock,
            prd_sale_price: product.salePrice,
            prd_vat: product.vat,
            vcn_id: product.vaccineId,
          };
          const prdId = await insertProduct(tx, { columns, tracksLots }, ctx);
          idsByKey.set(key, prdId);
          products.set(prdId, { prd_id: prdId, prd_name: product.name, prd_tracks_lots: tracksLots });
        }
        const lines = plan.items.map((item) => ({
          prdId: item.prdId ?? idsByKey.get(item.key),
          lotNumber: item.lotNumber,
          expiryDate: item.expiryDate,
          quantity: item.quantity,
          unitCost: item.unitCost,
        }));
        const senId = await insertEntry(
          tx,
          {
            entry: { date: plan.today, supplier: IMPORT_SUPPLIER, notes: `Carga desde Excel: ${name}` },
            lines,
            products,
            today: plan.today,
            extraChanges: [
              { field: "archivo", oldValue: null, newValue: name },
              { field: "productos_nuevos", oldValue: null, newValue: String(plan.created.size) },
            ],
          },
          ctx,
          idempotencyData
        );
        return {
          message: `Inventario cargado: ${plan.created.size} ${plan.created.size === 1 ? "producto nuevo" : "productos nuevos"} y ${lines.length} ${lines.length === 1 ? "lote" : "lotes"}.`,
          senId,
        };
      });
    },
  });
};
